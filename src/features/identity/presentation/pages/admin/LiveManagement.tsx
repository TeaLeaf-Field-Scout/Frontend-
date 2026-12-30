import { localDateTime as formatDateTime } from '../../components/helpers'
import { useOwnSessions, useViewer } from '../../services/queries'
import { ROLE_LABELS } from '@/shared/types'
import { userPath } from '../../components/helpers'
import type { DivisionSummary } from '../../../domain/models'
import { Pagination } from '@/shared/components'
import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useParams } from 'react-router'
import { z } from 'zod'
import { Badge, DescriptionList, ButtonLink, PageHeader, Button, Card, SelectField, TextField } from '@/shared/components'
import { isAppError } from '@/shared/api'
import { useCurrentSession, useSession } from '../../session/sessionContext'
import type { DirectoryEntry, LiveManagement, ReviewItem } from '../../../infrastructure/liveManagement'
import styles from '../../components/identity.module.css'

type Props = { live: LiveManagement }
const uuid = z.string().uuid()
const grantLabels = { 'review.queue.read_scoped': 'Read Review queue', 'review.details.read': 'Read Review details' }
function grantSummary(item: ReviewItem, pairs?: Awaited<ReturnType<LiveManagement['assignments']>>['pairs']) {
  const pair = pairs?.find(p => p.estateId === item.estateId && p.divisionId === item.divisionId)
  const scope = pair ? pair.estateCode + ' / ' + pair.divisionCode : 'Scope unavailable'
  return [grantLabels[item.permission], scope, item.expiresAt ? 'Expires ' + formatDateTime(item.expiresAt) : 'No expiry'].join(' - ')
}
const permissions = ['review.queue.read_scoped', 'review.details.read'] as const

function failure(error: unknown) {
  if (isAppError(error)) {
    if (error.status === 401) return 'Sign in again to continue.'
    if (error.status === 403) return 'This operation requires current management permission.'
    if (error.status === 404) return 'The requested account information is unavailable.'
    if (error.status === 503) return 'The service is unavailable. Check the account before retrying.'
    if (error.status === 409)
      return 'Account, assignment or version conflict. Reload and verify the target before continuing.'
    if (error.status === 400) return 'Check the selected values and identifiers.'
  }
  return 'The service could not confirm the result. Verify the account before retrying.'
}

export function LiveSessions({ live }: Props) {
  const { user, signedInAt } = useCurrentSession()
  const { expire } = useSession()
  const list = useOwnSessions()
  const client = useQueryClient()
  const end = useMutation({
    retry: false,
    mutationFn: (id: string) => (id === 'all' ? live.logoutAll() : live.revokeSession(id)),
    onSuccess: (_, id) => {
      if (id === 'all') expire()
      else {
        void client.invalidateQueries({ queryKey: ['identity', 'inbox', user.id, signedInAt] })
        void client.invalidateQueries({ queryKey: ['identity', 'personal-history', user.id, signedInAt] })
        return client.invalidateQueries({ queryKey: ['identity', 'own-sessions', user.id, signedInAt] })
      }
    },
  })
  return (
    <Card title="Your active sessions">
      {list.isPending && <p role="status">Checking sessions...</p>}
      {list.isError && <p role="alert">Session details unavailable. <Button onClick={() => void list.refetch()}>Retry session check</Button></p>}
      {list.isSuccess && (
        <>
          <p className={styles.caption}>{list.data.sessions.length} active &middot; Sri Lanka time (UTC+05:30)</p>
          <ul className={styles.securitySessions} aria-label="Active sessions">
            {list.data.sessions.map(s => (
              <li key={s.id} className={styles.securityInfo}>
                {s.id === list.data.current.id ? <Badge tone="success">Current session</Badge> : <strong>Other session</strong>}
                <p>Started <time dateTime={s.createdAt}>{formatDateTime(s.createdAt)}</time></p>
                <p>Expires <time dateTime={s.expiresAt}>{formatDateTime(s.expiresAt)}</time></p>
                {s.id !== list.data.current.id && (
                  <Button variant="secondary" disabled={end.isPending} onClick={() => { if (window.confirm('Revoke this session and sign it out?')) end.mutate(s.id) }}>
                    Revoke session
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div><Button
            variant="secondary"
            disabled={end.isPending}
            onClick={() => {
              if (window.confirm('Sign out of every session, including this one?')) end.mutate('all')
            }}
          >
            Sign out everywhere
          </Button></div>
        </>
      )}
      {end.isError && <p role="alert">{failure(end.error)}</p>}
    </Card>
  )
}

export function AccountActions({ live, target }: Props & { target: DirectoryEntry }) {
  return (
    <Actions
      key={target.id}
      live={live}
      id={target.id}
      labelId={target.companyUserId}
      active={target.status === 'active'}
      supervisor={target.role === 'SUPERVISOR'}
      suspended={target.status === 'suspended'}
    />
  )
}

function Actions({
  live,
  id,
  active,
  labelId,
  suspended,
  supervisor,
}: Props & { active: boolean; supervisor: boolean; id: string; labelId: string; suspended: boolean }) {
  const { user } = useCurrentSession()
  const client = useQueryClient()
  const { key, can } = useViewer()
  const pairs = useQuery({
    queryKey: [...key, 'pairs', id], queryFn: () => live.assignments(id),
    enabled: supervisor && can('identity.organization.manage'), retry: false,
  })
  const grants = useQuery({
    queryKey: [...key, 'review-grants', id], queryFn: () => live.grants(id),
    enabled: supervisor && user.id !== id, retry: false,
  })
  const action = useMutation({
    onSuccess: () => client.invalidateQueries({ queryKey: ['identity'] }),
    retry: false,
    mutationFn: (kind: 'suspended' | 'deactivated' | 'active' | 'revoke') =>
      kind === 'revoke' ? live.revoke(id) : live.status(id, kind),
  })
  if (user.id.toLowerCase() === id.toLowerCase()) return <p role="alert">Manage your own sessions in My Profile.</p>
  return (
    <>
      <Card title="Account lifecycle">
        <p>
          Selected account: {labelId}. Verify the account independently before making a change. Never use activation to
          recover an invitation.
        </p>
        <div className={styles.formGrid}>
          {(
            [
              ['suspended', 'Suspend'],
              ['active', 'Resume suspended account'],
              ['deactivated', 'Deactivate'],
              ['revoke', 'Revoke all sessions'],
            ] as const
          ).map(([kind, label]) => (
            <Button
              variant="secondary"
              key={kind}
              disabled={action.isPending || (kind === 'active' && !suspended) ||
                (kind === 'suspended' && !active) || (kind === 'deactivated' && !active && !suspended)}
              onClick={() => {
                if (window.confirm(label + ' for ' + labelId + '?')) action.mutate(kind)
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        {action.isSuccess && (
          <p role="status">
            {action.variables === 'revoke'
              ? 'Session revocation accepted.'
              : 'Account status updated to ' + action.variables + '.'}
          </p>
        )}
        {action.isError && <p role="alert">{failure(action.error)}</p>}
      </Card>
      {supervisor && <Card title="Supervisor Review permissions">
        {grants.isError ? <p role="alert">{failure(grants.error)}</p> : grants.isPending ? <p>Loading permissions...</p>
          : grants.data.grants.length === 0 ? <p>No Review grants.</p>
          : <ul>{grants.data.grants.map(g => <li key={g.permission + g.divisionId}>{grantSummary(g, pairs.isSuccess ? pairs.data.pairs : undefined)}</li>)}</ul>}
        <ButtonLink to={userPath(id) + '/scope'}>Manage Review permissions</ButtonLink>
      </Card>}
    </>
  )
}

export function GrantEditor({ live, id, labelId, active }: Props & { id: string; labelId: string; active: boolean }) {
  const { key, can } = useViewer()
  const pairs = useQuery({
    queryKey: [...key, 'pairs', id], queryFn: () => live.assignments(id),
    enabled: can('identity.organization.manage'), retry: false,
  })
  const choices = active && can('identity.organization.manage') && pairs.isSuccess ? pairs.data.pairs : []
  const [items, setItems] = useState<ReviewItem[]>([])
  const [problem, setProblem] = useState('')
  const client = useQueryClient()
  const read = useMutation({ mutationFn: () => live.grants(id), retry: false, onSuccess: (data) => setItems(data.grants) })
  const save = useMutation({
    retry: false,
    mutationFn: (version: number) => live.replace(id, version, items),
    onSuccess: () => {
      read.reset()
      setItems([])
      void client.invalidateQueries({ queryKey: ['identity'] })
    },
  })
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const pair = choices.find(p => p.divisionId === fields.get('pair'))
    const permission = z.enum(permissions).safeParse(fields.get('permission'))
    if (!pair || !permission.success) return setProblem('Select an assigned estate and division.')
    const expiry = String(fields.get('expiry'))
    if (expiry && !(Date.parse(expiry) > Date.now())) return setProblem('Choose a future expiry.')
    if (
      items.some((i) => i.estateId === pair.estateId && i.divisionId === pair.divisionId && i.permission === permission.data)
    )
      return setProblem('That grant is already listed.')
    setProblem('')
    setItems([
      ...items,
      {
        estateId: pair.estateId,
        divisionId: pair.divisionId,
        permission: permission.data,
        expiresAt: expiry ? new Date(expiry).toISOString() : null,
      },
    ])
    event.currentTarget.reset()
  }
  return (
    <Card title="Supervisor Review permissions">
      <p>
        Each grant applies to one verified estate and division pair. Saving replaces all Review grants and can invalidate
        sessions. Removing a grant does not remove the organizational assignment.
      </p>
      <Button
        variant="secondary"
        disabled={read.isPending || save.isPending}
        onClick={() => {
          save.reset()
          setProblem('')
          read.mutate()
        }}
      >
        Load grants
      </Button>
      {read.isError && <p role="alert">{failure(read.error)}</p>}
      {save.isError && <p role="alert">{failure(save.error)}</p>}
      {save.isSuccess && <p role="status">Review permissions saved. Load grants to edit again.</p>}
      {read.isSuccess && (
        <>
          <p>
            {items.length} grants
          </p>
          {items.map((i, index) => (
            <p key={i.permission + i.estateId + i.divisionId} style={{ overflowWrap: 'anywhere' }}>
              {grantSummary(i, choices)}{' '}
              <Button
                variant="secondary"
                disabled={save.isPending}
                onClick={() => setItems(items.filter((_, n) => n !== index))}
              >
                Remove
              </Button>
            </p>
          ))}
          {!choices.length ? <p>{!active ? 'Only grant removal is available.' : !can('identity.organization.manage')
            ? 'Assignment access is required to select a scope.' : pairs.isError ? 'Assignments unavailable.' :
              pairs.isPending ? 'Loading assignments...' : 'Save an assignment before adding permissions.'}</p> :
          <form className={styles.form} onSubmit={add}>
            <div className={styles.formGrid}>
              <SelectField label="Assigned estate / division" name="pair"
                options={choices.map(p => ({ value: p.divisionId, label: p.estateCode + ' / ' + p.divisionCode }))} />
              <SelectField
                label="Permission"
                name="permission"
                options={permissions.map((value) => ({ value, label: grantLabels[value] }))}
              />
              <TextField label="Expiry (local time, optional)" name="expiry" type="datetime-local" />
            </div>
            {problem && <p role="alert">{problem}</p>}
            <Button type="submit" disabled={save.isPending || items.length >= 100}>
              Add to draft
            </Button>
          </form>}
          <Button
            disabled={save.isPending || save.isError || read.isPending || (!active && items.length > 0)}
            onClick={() => {
              if (window.confirm('Replace all Review grants for ' + labelId + ' with these ' + items.length + ' grants?'))
                save.mutate(read.data.version)
            }}
          >
            Save grant set
          </Button>
        </>
      )}
    </Card>
  )
}

type Subject = Props & { id: string }
function IdentityEdits({ live, target }: Props & { target: DirectoryEntry }) {
  const { id } = target
  const client = useQueryClient()
  const { key, profile, can, editRestriction } = useViewer()
  const staffForm = useRef<HTMLFormElement>(null)
  const roleForm = useRef<HTMLFormElement>(null)
  const restriction = editRestriction(target)
  const editable = !restriction
  const staffAccess = editable && can('identity.staff.manage')
  const roleAccess = editable && target.role !== 'ADMINISTRATOR' && can('identity.roles.manage')
  const staff = useQuery({
    queryKey: [...key, 'staff', id],
    queryFn: () => live.staff(id),
    enabled: staffAccess,
    retry: false,
  })
  const role = useQuery({
    queryKey: [...key, 'role', id],
    queryFn: () => live.role(id),
    enabled: roleAccess,
    retry: false,
  })
  const roles = useQuery({
    queryKey: [...key, 'catalogue'],
    queryFn: live.roles,
    enabled: roleAccess && role.isSuccess && role.data.role === target.role,
    retry: false,
  })
  const candidates = roles.data?.filter(item => item.role !== 'ADMINISTRATOR' && item.role !== role.data?.role) ?? []
  const changed = () => client.invalidateQueries({ queryKey: ['identity'] })
  const refreshConflict = (error: unknown) => {
    if (isAppError(error) && error.status === 409) return changed()
  }
  const change = useMutation({
    retry: false,
    onError: refreshConflict,
    mutationFn: (v: { version: number; reason: string; role: string }) => live.transfer(id, v.version, v.reason, v.role),
    onSuccess: changed,
  })
  const update = useMutation({
    retry: false,
    onError: refreshConflict,
    mutationFn: (v: { version: number; reason: string; employeeId: string }) =>
      live.saveStaff(id, v.version, v.reason, v.employeeId),
    onSuccess: changed,
  })
  useBlocker(({ currentLocation, nextLocation }) => {
    // Never interrupt session expiry or a redirect out of administration.
    if (!nextLocation.pathname.startsWith('/admin/') || nextLocation.pathname === currentLocation.pathname) return false
    const dirty = [staffForm.current, roleForm.current].some(form =>
      form && Array.from(form.elements).some(field =>
        field instanceof HTMLInputElement ? field.value !== field.defaultValue :
          field instanceof HTMLSelectElement && field.selectedIndex > 0))
    return !!dirty && !window.confirm('Discard unsaved changes? Previously saved changes will remain.')
  })
  return (
    <>
      {profile.isPending || staff.isFetching || role.isFetching ? (
        <p role="status">Checking editing access...</p>
      ) : profile.isError ? (
        <p role="alert">{failure(profile.error)}</p>
      ) : !editable ? (
        <p>No editable fields available for this account. {restriction}</p>
      ) : null}
      {target.role === 'ADMINISTRATOR' && <p>Administrator roles are protected.</p>}
      {staffAccess && staff.isSuccess && (
        <Card title="Staff information" className={styles.accountSection}>
          <form
            className={styles.form}
            ref={staffForm}
            aria-label="Staff information"
            key={staff.data.version}
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              if (update.isPending || staff.isFetching || !staffAccess || !staff.data.version) return
              update.mutate({
                version: staff.data!.version,
                reason: String(form.get('reason')),
                employeeId: String(form.get('employeeId')),
              })
            }}
          >
            <TextField
              hint="Use 1 to 64 letters, numbers, hyphens or underscores."
              label="Employee ID"
              name="employeeId"
              required
              defaultValue={staff.data.employeeId ?? ''}
              pattern="[A-Za-z0-9_\-]{1,64}"
              maxLength={64}
            />
            <TextField label="Reason" required name="reason" pattern=".*\S.*" maxLength={500} />
            <Button type="submit" disabled={staff.isFetching || !staff.data.version} loading={update.isPending}>
              Save staff details
            </Button>
            {update.isError && <p role="alert">{failure(update.error)}</p>}
            {update.isSuccess && <p role="status">Staff details saved</p>}
          </form>
        </Card>
      )}
      {roleAccess && role.isSuccess && role.data.role === target.role && roles.isSuccess && (
        <Card title="Change role" className={styles.accountSection}>
          <p>Current role: {ROLE_LABELS[role.data.role]}</p>
          <form
            className={styles.form}
            ref={roleForm}
            aria-label="Change role"
            key={role.data.version}
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const next = String(form.get('role'))
              if (change.isPending || role.isFetching || !role.data.version || !roleAccess ||
                !candidates.some(item => item.role === next)) return
              if (window.confirm('Change role and revoke sessions?'))
                change.mutate({
                  version: role.data!.version,
                  reason: String(form.get('reason')),
                  role: next,
                })
            }}
          >
            <p>Resolve unrevoked assignments, account permissions and scoped grants first.
              Even an expired grant can block a transfer until revoked. Changing the role revokes this user's sessions.</p>
            <SelectField
              label="New role"
              name="role"
              required
              options={candidates.map(item => ({ value: item.role, label: ROLE_LABELS[item.role] }))}
            />
            <TextField label="Reason" name="reason" required pattern=".*\S.*" maxLength={500} />
            <Button type="submit" disabled={role.isFetching || !role.data.version || !candidates.length} loading={change.isPending}>
              Change role
            </Button>
            {change.isError && <p role="alert">{failure(change.error)}</p>}
            {change.isSuccess && <p role="status">Role changed</p>}
          </form>
        </Card>
      )}
      {staffAccess && staff.isError && <p role="alert">Staff information: {failure(staff.error)}</p>}
      {roleAccess && (role.isError || roles.isError) && <p role="alert">Role information: {failure(role.error ?? roles.error)}</p>}
      {roleAccess && role.isSuccess && role.data.role !== target.role && <p role="alert">Role changed. Reload the account before editing.</p>}
    </>
  )
}

export function MembershipEditor({ live, id, divisions }: Subject & { divisions?: DivisionSummary[] }) {
  const [page, setPage] = useState(1)
  const [invalid, setInvalid] = useState(false)
  const client = useQueryClient()
  const { key } = useViewer()
  const query = useQuery({ queryKey: [...key, 'pairs', id], queryFn: () => live.assignments(id), retry: false })
  const history = useQuery({
    queryKey: [...key, 'pair-history', id, page],
    queryFn: () => live.assignmentHistory(id, page),
    enabled: !!query.data,
    retry: false,
  })
  const save = useMutation({
    mutationFn: (v: { version: number; reason: string; pairs: { estateId: string; divisionId: string }[] }) =>
      live.assign(id, v.version, v.reason, v.pairs),
    onSuccess: () => client.invalidateQueries({ queryKey: ['identity'] }),
  })
  const current = query.data
  const rows = divisions?.filter((d) => d.recordId && d.status === 'active')
  if (!current || !rows || current.pairs.some((pair) => !rows.some((d) => d.recordId === pair.divisionId)))
    return (
      <Card title="Scope tree">
        {query.isPending ? 'Loading assignments...' : 'Complete assignment data unavailable. Editing is disabled.'}
      </Card>
    )
  return (
    <>
      <Card title="Scope tree">
        <form
          className={styles.form}
          key={current.version}
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const ids = data.getAll('division')
            setInvalid(ids.length > 100)
            if (
              ids.length > 100 ||
              !window.confirm('Replace exact assignments? Removed pairs lose their grants and affected sessions will end.')
            )
              return
            const pairs = rows
              .filter((d) => ids.includes(d.recordId!))
              .map((d) => ({ estateId: d.parentId!, divisionId: d.recordId! }))
            if (pairs.every((p) => p.estateId) && pairs.length === ids.length)
              save.mutate({ version: current.version, pairs, reason: String(data.get('reason')) })
          }}
        >
          <p>Select up to 100 divisions. An empty selection removes all scope-dependent access.</p>
          {rows.map((d) => (
            <label key={d.recordId}>
              <input
                type="checkbox"
                name="division"
                value={d.recordId}
                defaultChecked={current.pairs.some((p) => p.divisionId === d.recordId)}
              />{' '}
              {d.estateId} / {d.id} {d.name}
            </label>
          ))}
          {invalid && <p role="alert">Select no more than 100 divisions.</p>}
          <TextField label="Assignment reason" name="reason" required maxLength={500} />
          <Button type="submit" loading={save.isPending}>
            Save assignments
          </Button>
          {save.isError && <p role="alert">{failure(save.error)}</p>}
          {save.isSuccess && <p role="status">Assignments updated</p>}
        </form>
      </Card>
      <Card title="Assignment history">
        {history.data ? (
          <>
            {!history.data.items.length && <p>No assignment history.</p>}
            {history.data.items.map((item, i) => (
              <p key={i}>
                {item.estateCode} / {item.divisionCode} {formatDateTime(item.assignedAt)}{' '}
                {item.revokedAt ? 'Revoked ' + formatDateTime(item.revokedAt) : 'Current'}
              </p>
            ))}
            <Pagination
              page={page}
              pageSize={10}
              total={history.data.total}
              onPageChange={setPage}
              itemLabel="assignments"
            />
          </>
        ) : (
          <p>{history.isError ? 'History unavailable' : 'Checking history...'}</p>
        )}
      </Card>
    </>
  )
}

export function EditAccount({ live }: Props) {
  const { userId = '' } = useParams()
  const { user } = useCurrentSession()
  const { key } = useViewer()
  const valid = uuid.safeParse(userId).success
  const q = useQuery({
    queryKey: [...key, 'entry', userId],
    queryFn: () => live.detail(userId),
    enabled: valid,
    retry: false,
  })
  return (
    <div className={styles.workspace}>
      <PageHeader title="Edit user" back={{ to: '/admin/users', label: 'Back to users' }} />
      {!valid || q.isError ? (
        <p role="alert">
          {valid && isAppError(q.error) && q.error.status !== 404 ? failure(q.error) : 'Account unavailable'}
        </p>
      ) : !q.data ? (
        <p role="status">Loading account...</p>
      ) : q.data.id !== userId ? (
        <p role="alert">Account unavailable</p>
      ) : (
        <>
          <Card title="Account identification" className={styles.accountSection}>
            <DescriptionList columns={2} items={[
              { label: 'Full name', value: q.data.fullName },
              { label: 'Company User ID', value: q.data.companyUserId },
              { label: 'Registered email', value: q.data.email ?? 'Unavailable' },
              { label: 'Role', value: ROLE_LABELS[q.data.role] },
            ]} />
            <p className={styles.caption}>Only the account owner can update their name or verify a new email in My Profile.</p>
          </Card>
          {user.id.toLowerCase() === userId.toLowerCase() ? (
            <ButtonLink to="/profile">My Profile</ButtonLink>
          ) : (
            <IdentityEdits key={JSON.stringify([...key, userId])} live={live} target={q.data} />
          )}
          <div><ButtonLink variant="secondary" to={userPath(userId)}>Back to user details</ButtonLink></div>
        </>
      )}
    </div>
  )
}
