import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { z } from 'zod'
import { Button, Card, SelectField, TextField } from '@/shared/components'
import { isAppError } from '@/shared/api'
import { useCurrentSession, useSession } from '../../session/sessionContext'
import type { LiveManagement, ReviewItem } from '../../../infrastructure/liveManagement'
import styles from '../../components/identity.module.css'

type Props = { live: LiveManagement }
const uuid = z.string().uuid()
const permissions = ['review.queue.read_scoped', 'review.details.read'] as const

function failure(error: unknown) {
  if (isAppError(error)) {
    if (error.status === 401) return 'Sign in again to continue.'
    if (error.status === 403) return 'This operation requires current management permission.'
    if (error.status === 409) return 'Account, assignment or version conflict. Reload and verify the target before continuing.'
    if (error.status === 400) return 'Check the selected values and identifiers.'
  }
  return 'The service could not confirm the result. Verify the account before retrying.'
}

export function LiveSessions({ live }: Props) {
  const { user, signedInAt } = useCurrentSession()
  const { expire } = useSession()
  const list = useQuery({
    queryKey: ['identity', 'own-sessions', user.id, signedInAt],
    queryFn: async () => {
      const [context, sessions] = await Promise.all([live.context(), live.sessions()])
      if (context.userId !== user.id || !sessions.some(s => s.id === context.sessionId)) throw new Error('Session changed')
      return { context, sessions }
    }, retry: false, gcTime: 0,
  })
  const end = useMutation({
    retry: false,
    mutationFn: (id: string) => id === 'all' ? live.logoutAll() : live.revokeSession(id),
    onSuccess: (_, id) => {
      if (id === 'all') expire()
      else void list.refetch()
    },
  })
  return <Card title="Your active sessions">
    {list.isPending && <p role="status">Checking sessions...</p>}
    {list.isError && <Button onClick={() => void list.refetch()}>Retry session check</Button>}
    {list.isSuccess && <>
      <p>{user.fullName} · {user.companyUserId} · {list.data.context.authenticationMethods.join(' + ')}</p>
      {list.data.sessions.map(s => <p key={s.id}>
        {s.id === list.data.context.sessionId ? 'Current session' : 'Session'} · Started {new Date(s.createdAt).toLocaleString()} · Expires {new Date(s.expiresAt).toLocaleString()}{' '}
        {s.id !== list.data.context.sessionId && <Button variant="secondary" disabled={end.isPending} onClick={() => end.mutate(s.id)}>Revoke session</Button>}
      </p>)}
      <Button variant="secondary" disabled={end.isPending} onClick={() => {
        if (window.confirm('Sign out of every session, including this one?')) end.mutate('all')
      }}>Sign out everywhere</Button>
    </>}
    {end.isError && <p role="alert">{failure(end.error)}</p>}
  </Card>
}

export function AccountActions({ live }: Props) {
  const { userId = '' } = useParams()
  const target = useQuery({ queryKey: ['identity','entry',userId], enabled: uuid.safeParse(userId).success, queryFn: () => live.detail(userId) })
  if (!target.data) return null
  return <Actions key={userId} live={live} id={userId} labelId={target.data.companyUserId} supervisor={target.data.role === 'SUPERVISOR'} suspended={target.data.status === 'suspended'} />
}

function Actions({ live, id, labelId, suspended, supervisor }: Props & { supervisor: boolean; id: string; labelId: string; suspended: boolean }) {
  const { user } = useCurrentSession()
  const client = useQueryClient()
  const action = useMutation({
    onSuccess: () => client.invalidateQueries({queryKey:['identity']}),
    retry: false,
    mutationFn: (kind: 'suspended' | 'deactivated' | 'active' | 'revoke') =>
      kind === 'revoke' ? live.revoke(id) : live.status(id, kind),
  })
  if (user.id.toLowerCase() === id.toLowerCase()) return <p role="alert">Manage your own sessions in My Profile.</p>
  return <>
    <Card title="Account lifecycle">
      <p>Selected account: {labelId}. Verify the account independently before making a change. Never use activation to recover an invitation.</p>
      <div className={styles.formGrid}>
      {([['suspended','Suspend'],['active','Resume suspended account'],['deactivated','Deactivate'],['revoke','Revoke all sessions']] as const).map(([kind,label]) =>
        <Button variant="secondary" key={kind} disabled={action.isPending || (kind === 'active' && !suspended)}
          onClick={() => { if (window.confirm(label + ' for ' + labelId + '?')) action.mutate(kind) }}>{label}</Button>)}
      </div>
      {action.isSuccess && <p role="status">{action.variables === 'revoke' ? 'Session revocation accepted.' : 'Account status updated to ' + action.variables + '.'}</p>}
      {action.isError && <p role="alert">{failure(action.error)}</p>}
    </Card>
    {supervisor && <GrantEditor live={live} id={id} labelId={labelId} />}
  </>
}

export function GrantEditor({ live, id, labelId }: Props & { id: string; labelId: string }) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const [problem, setProblem] = useState('')
  const client = useQueryClient()
  const read = useMutation({ mutationFn: () => live.grants(id), retry: false, onSuccess: data => setItems(data.grants) })
  const save = useMutation({
    retry: false,
    mutationFn: (version: number) => live.replace(id, version, items),
    onSuccess: () => { read.reset(); setItems([]); void client.invalidateQueries({ queryKey: ['identity'] }) },
  })
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const estateId = uuid.safeParse(String(fields.get('estate')).toLowerCase())
    const divisionId = uuid.safeParse(String(fields.get('division')).toLowerCase())
    const permission = z.enum(permissions).safeParse(fields.get('permission'))
    if (!estateId.success || !divisionId.success || !permission.success) return setProblem('Enter valid estate and division UUIDs.')
    const expiry = String(fields.get('expiry'))
    if (expiry && !(Date.parse(expiry) > Date.now())) return setProblem('Choose a future expiry.')
    if (items.some(i => i.estateId === estateId.data && i.divisionId === divisionId.data && i.permission === permission.data))
      return setProblem('That grant is already listed.')
    setProblem('')
    setItems([...items, { estateId: estateId.data, divisionId: divisionId.data, permission: permission.data, expiresAt: expiry ? new Date(expiry).toISOString() : null }])
    event.currentTarget.reset()
  }
  return <Card title="Supervisor Review permissions">
    <p>Each grant applies to one verified estate and division pair. Saving replaces all Review grants and can invalidate sessions. Removing a grant does not remove the organizational assignment.</p>
    <Button variant="secondary" disabled={read.isPending || save.isPending} onClick={() => { save.reset(); setProblem(''); read.mutate() }}>Load grants</Button>
    {read.isError && <p role="alert">{failure(read.error)}</p>}
    {save.isError && <p role="alert">{failure(save.error)}</p>}
    {save.isSuccess && <p role="status">Saved version {save.data.version}. Load grants to edit again.</p>}
    {read.isSuccess && <>
      <p>Version {read.data.version} · {items.length} grants</p>
      {items.map((i, index) => <p key={i.permission + i.estateId + i.divisionId} style={{overflowWrap:'anywhere'}}>
        {i.permission} · Estate {i.estateId} · Division {i.divisionId} · {i.expiresAt ?? 'No expiry'}{' '}
        <Button variant="secondary" disabled={save.isPending} onClick={() => setItems(items.filter((_, n) => n !== index))}>Remove</Button>
      </p>)}
      <form className={styles.form} onSubmit={add}>
        <div className={styles.formGrid}>
          <TextField label="Estate UUID" name="estate" required />
          <TextField label="Division UUID" name="division" required />
          <SelectField label="Permission" name="permission" options={permissions.map(value => ({ value, label: value }))} />
          <TextField label="Expiry (local time, optional)" name="expiry" type="datetime-local" />
        </div>
        {problem && <p role="alert">{problem}</p>}
        <Button type="submit" disabled={save.isPending || items.length >= 100}>Add to draft</Button>
      </form>
      <Button disabled={save.isPending || save.isError} onClick={() => {
        if (window.confirm('Replace all Review grants for ' + labelId + ' with these ' + items.length + ' grants?')) save.mutate(read.data.version)
      }}>Save grant set</Button>
    </>}
  </Card>
}
