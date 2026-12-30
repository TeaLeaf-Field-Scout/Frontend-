import { Assigned, AssignedScope } from './LivePanels'
import { useQuery } from '@tanstack/react-query'
import type { DirectoryEntry } from '../../../infrastructure/liveManagement'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  Avatar,
  Banner,
  Button,
  ButtonLink,
  Card,
  DataTable,
  DescriptionList,
  PageHeader,
  Tabs,
  Timeline,
  tabPanelProps,
  usePageBreadcrumbs,
} from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { localDateTime as formatDateTime } from '../../components/helpers'
import { formatIsoDate } from '@/shared/utilities/format'
import type { DeviceSession, InvitationStatus, UserDetail } from '../../../domain/models'
import { roleDefinition } from '../../../domain/roles'
import { shortEstateName } from '../../../domain/scope'
import { preferredLanguageLabel } from '../../../domain/userFields'
import { useSession } from '../../session/sessionContext'
import { QueryBoundary, RoleBadge, SessionStatusBadge, StatusBadge } from '../../components/common'
import { userPath, activityLink, divisionPath, estatePath, useDemoWording, useRelativeTime } from '../../components/helpers'
import { useUserDetail, useViewer } from '../../services/queries'
import styles from '../../components/identity.module.css'

type TabId = 'overview' | 'scope' | 'sessions' | 'activity'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'scope', label: 'Scope assignments' },
  { id: 'sessions', label: 'Device sessions' },
  { id: 'activity', label: 'Activity' },
] as const

/** Navigation state set by the create and edit forms, so the outcome is announced here. */
export interface UserSavedState {
  userSaved?: 'created' | 'updated' | 'scope'
  /** Create only: the invitation status the backend returned with the new account. */
  invitation?: InvitationStatus
}

/** Only what the backend reported: an invitation is never described as sent unless confirmed. */
function invitationMessage(status: InvitationStatus | undefined, demo: boolean): string {
  switch (status) {
    case 'sent':
      return 'Invitation sent: the user can now set up sign-in.'
    case 'pending':
      return 'Invitation pending: the backend has queued it but has not confirmed that it was sent.'
    case 'not_sent':
      return demo ? 'No invitation was sent (demonstration data).' : 'No invitation was sent.'
    default:
      return 'Invitation status was not reported.'
  }
}

function estateValue(detail: UserDetail): string {
  if (detail.user.role === 'ADMINISTRATOR') return `All estates (${detail.estates.length})`
  if (detail.user.role === 'FIELD_WORKER') return detail.estates.map((estate) => estate.name).join(', ') || '—'
  return detail.estates.map((estate) => shortEstateName(estate.name)).join(', ') || '—'
}

/** ID-04 User Detail (Figma 15:459 and the per-user variants). */
import { AccountActions } from './LiveManagement'
import { useIdentityServices as useLiveServices } from '../../services/identityServices'
export function UserDetailPage() {
  const { live } = useLiveServices()

  const { userId = '' } = useParams()
  const query = useUserDetail(userId)
  const { key } = useViewer()
  const account = useQuery({ queryKey: [...key, 'entry', userId], enabled: !!live, queryFn: () => live!.detail(userId) })
  const name = live ? account.data?.fullName : query.data?.user.fullName
  usePageBreadcrumbs(
    name
      ? [
          { label: 'Administration', to: '/admin' },
          { label: 'Users', to: '/admin/users' },
          { label: name },
        ]
      : null,
  )
  return (
    <div className={styles.workspace}>
      {live ? <QueryBoundary query={account}>{entry => entry.id === userId
          ? <UserDetailView key={JSON.stringify([...key, entry.id])} detail={entry} />
          : <p role="alert">Account unavailable</p>}</QueryBoundary>
        : <QueryBoundary query={query}>{detail => <UserDetailView detail={detail} />}</QueryBoundary>}
    </div>
  )
}

function PreviewSections({ detail, tab }: { detail: UserDetail; tab: TabId }) {
  const { user } = detail
  const location = useLocation()
  const navigate = useNavigate()
  const savedState = location.state as UserSavedState | null
  const saved = savedState?.userSaved
  const [showSaved, setShowSaved] = useState(Boolean(saved))
  const relative = useRelativeTime()
  const { demo, illustrative } = useDemoWording()
  const definition = roleDefinition(user.role)
  const isFieldWorker = user.role === 'FIELD_WORKER'
  const { state: session } = useSession()
  // Both checks: the data layer returns personal details to Administrators only, and the
  // screen shows them only while an Administrator is signed in.
  const personal = session.status === 'signed_in' && session.session.user.role === 'ADMINISTRATOR' ? detail.personal : null
  const details = user.roleDetails
  const roleDetailItems =
    details.role === 'ADMINISTRATOR'
      ? [{ label: 'Two-factor authentication', value: details.mfaRequired ? 'Required' : 'Not set' }]
      : details.role === 'SUPERVISOR'
        ? [
            { label: 'Reports to', value: detail.reportsTo ? `${detail.reportsTo.fullName} (${detail.reportsTo.id})` : '—' },
            { label: 'Office phone', value: details.officePhone ?? '—' },
          ]
        : details.role === 'DISEASE_EXPERT'
          ? [
              { label: 'Registration number', value: details.registrationNumber },
              { label: 'Institution', value: details.institution ?? '—' },
              { label: 'Qualifications', value: details.qualifications ?? '—' },
            ]
          : details.role === 'FIELD_WORKER'
            ? [
                { label: 'Supervisor', value: detail.supervisor ? `${detail.supervisor.fullName} (${detail.supervisor.id})` : '—' },
                { label: 'Mobile number', value: details.mobileNumber },
              ]
            : [{ label: 'Organisation or department', value: details.organisation ?? '—' }]

  const savedMessage =
    saved === 'created'
      ? `${user.fullName} was created with Company User ID ${user.id}. Account status: ${user.status === 'active' ? 'Active' : 'Inactive'}.`
      : saved === 'scope'
        ? `The scope of ${user.fullName} was updated.`
        : `The changes to ${user.fullName} were saved.`

  const overview = (
    <Card title="Account information">
      <DescriptionList
        columns={3}
        items={[
          { label: 'Full name', value: user.fullName },
          { label: 'Role', value: ROLE_LABELS[user.role] },
          { label: 'Status', value: <StatusBadge status={user.status} /> },
          isFieldWorker
            ? { label: 'Primary estate', value: detail.estates[0] ? `${detail.estates[0].id} ${shortEstateName(detail.estates[0].name)}` : '—' }
            : {
                label: 'Estate scope',
                value: detail.estates.map((estate) => `${estate.id} ${shortEstateName(estate.name)}`).join(', ') || '—',
              },
          { label: isFieldWorker ? 'Capture permissions' : 'Permissions', value: definition.permissionSummary },
          { label: isFieldWorker ? 'Last device session' : 'Last sign-in', value: relative(user.lastSignInAt) },
          { label: 'Phone number', value: user.phone },
          { label: 'Employee / Staff ID', value: user.employeeId },
          { label: 'Preferred language', value: preferredLanguageLabel(user.preferredLanguage) },
          ...roleDetailItems,
        ]}
      />
    </Card>
  )

  const personalCard = personal && (
    <Card title="Personal details">
      <p className={styles.caption}>Visible to Administrators only.</p>
      <DescriptionList
        columns={2}
        items={[
          { label: 'NIC', value: personal.nicMasked ?? 'Not provided' },
          { label: 'Date of birth', value: personal.dateOfBirth ?? 'Not provided' },
        ]}
      />
    </Card>
  )

  const scopeCard = (
    <Card
      title="Scope assignments"
      action={
        user.role !== 'ADMINISTRATOR' ? (
          <Link to={`/admin/users/${user.id}/scope`} className={styles.link}>
            Manage scopes
          </Link>
        ) : undefined
      }
    >
      {isFieldWorker ? (
        <DataTable
          caption="Division scope"
          rows={detail.divisions}
          rowKey={(division) => division.id}
          onRowActivate={(division) => navigate(divisionPath(division.id))}
          empty={<p className={styles.caption}>No divisions are assigned.</p>}
          columns={[
            { id: 'division', header: 'Division', cell: (division) => <span className={styles.idStrong}>{division.name}</span> },
            { id: 'id', header: 'Division ID', cell: (division) => division.id },
            { id: 'estate', header: 'Estate', cell: (division) => division.estateName },
            { id: 'assigned', header: 'Assigned', cell: () => (user.scopeAssignedAt ? formatIsoDate(user.scopeAssignedAt) : '—') },
            { id: 'status', header: 'Status', cell: (division) => <StatusBadge status={division.status} /> },
          ]}
        />
      ) : (
        <DataTable
          caption="Estate scope"
          rows={detail.estates}
          rowKey={(estate) => estate.id}
          onRowActivate={(estate) => navigate(estatePath(estate.id))}
          empty={<p className={styles.caption}>No estates are assigned.</p>}
          columns={[
            { id: 'estate', header: 'Estate', cell: (estate) => <span className={styles.idStrong}>{estate.name}</span> },
            { id: 'id', header: 'Estate ID', cell: (estate) => estate.id },
            { id: 'region', header: 'Region', cell: (estate) => estate.region },
            { id: 'assigned', header: 'Assigned', cell: () => (user.scopeAssignedAt ? formatIsoDate(user.scopeAssignedAt) : '—') },
            { id: 'status', header: 'Status', cell: (estate) => <StatusBadge status={estate.status} /> },
          ]}
        />
      )}
    </Card>
  )

  const sessionsCard = (
    <Card
      title={`Recent device sessions${illustrative}`}
      action={
        <Link to={`/admin/device-sessions?user=${user.id}`} className={styles.link}>
          All sessions
        </Link>
      }
    >
      <DataTable<DeviceSession>
        caption="Device sessions"
        rows={detail.deviceSessions}
        rowKey={(session) => session.id}
        onRowActivate={(session) => navigate(`/admin/device-sessions?session=${session.id}`)}
        empty={
          <p className={styles.caption}>
            {isFieldWorker
              ? `No device sessions yet — ${user.id} has not signed in. Sessions appear after the first mobile sign-in.`
              : 'No device sessions are listed for this user. Field Workers sign in on the mobile app.'}
          </p>
        }
        columns={[
          { id: 'session', header: 'Session', cell: (session) => <span className={styles.idStrong}>{session.id}</span> },
          { id: 'device', header: 'Device', cell: (session) => session.device },
          { id: 'seen', header: 'Last seen', cell: (session) => relative(session.lastSeenAt) },
          { id: 'status', header: 'Status', cell: (session) => <SessionStatusBadge status={session.status} /> },
        ]}
      />
    </Card>
  )

  const activityCard = (
    <Card title={`Recent activity — ${user.fullName}${illustrative}`}>
      {detail.activity.length === 0 ? (
        <p className={styles.caption}>No activity is recorded for this user.</p>
      ) : (
        <Timeline
          label={`Recent activity for ${user.fullName}`}
          items={detail.activity.map((event, index) => {
            const to = activityLink(event)
            return {
              id: event.id,
              state: index === detail.activity.length - 1 ? 'open' : 'done',
              title: to ? (
                <Link to={to} className={styles.link}>
                  {event.title}
                </Link>
              ) : (
                event.title
              ),
              detail: [event.detail, relative(event.at)].filter(Boolean).join(' · '),
            }
          })}
        />
      )}
    </Card>
  )

  return <>
      {showSaved && (
        <Banner tone="success" title={saved === 'created' ? 'User created' : 'Changes saved'} onDismiss={() => setShowSaved(false)}>
          {savedMessage}
          {demo && ' The change is held in this browser tab only (demonstration data).'}
          {saved === 'created' && ` ${invitationMessage(savedState?.invitation, demo)}`}
        </Banner>
      )}
            {tab === 'overview' && (
              <>
                {overview}
                {personalCard}
                {scopeCard}
                {sessionsCard}
              </>
            )}
            {tab === 'scope' && scopeCard}
            {tab === 'sessions' && sessionsCard}
            {tab === 'activity' && activityCard}
  </>
}

function UserDetailView({ detail }: { detail: UserDetail | DirectoryEntry }) {
  const [tab, setTab] = useState<TabId>('overview')
  const { live } = useLiveServices()
  const api = 'companyUserId' in detail
  const user = api ? detail : detail.user
  const { key, can, editRestriction, profile } = useViewer()
  const reason = api ? editRestriction(user) : null
  const staffAccess = api && !!live && can('identity.users.manage') && can('identity.staff.manage')
  const staff = useQuery({
    queryKey: [...key, 'staff', user.id],
    queryFn: () => live!.staff(user.id),
    enabled: staffAccess,
    retry: false,
  })
  const employeeId = profile.isPending ? 'Checking access...'
    : profile.isError ? 'Unavailable'
    : !staffAccess ? 'Restricted'
    : staff.isPending ? 'Loading...'
    : staff.isError ? 'Unavailable'
    : staff.data.employeeId ?? 'Not assigned'
  const publicId = api ? detail.companyUserId : detail.user.id
  const created = user.createdAt ? formatIsoDate(user.createdAt) : 'Unavailable'
  const email = user.email ?? 'Unavailable'
  const status = user.status === 'active' || user.status === 'inactive' ? <StatusBadge status={user.status} /> : user.status
  return <>
      <PageHeader
        back={{ to: '/admin/users', label: 'Back to users' }}
        title={user.fullName}
        subtitle={api ? undefined : `${publicId} · ${ROLE_LABELS[user.role]} · ${email}`}
        actions={api ? (reason
          ? <Button disabled icon="edit" aria-describedby="edit-restriction">Edit user</Button>
          : <ButtonLink to={userPath(user.id) + '/edit'} icon="edit">Edit user</ButtonLink>) :
          <>
            <ButtonLink to={`/admin/device-sessions?user=${user.id}`} variant="destructiveOutline" icon="lock">
              Revoke sessions
            </ButtonLink>
            <ButtonLink to={`/admin/users/${user.id}/edit`} icon="edit">
              Edit user
            </ButtonLink>
          </>
        }
      />
      {reason && <p id="edit-restriction" className={styles.caption} role="status">{reason}</p>}
      <div className={styles.sideFirst}>
        <Card aria-label={api ? "Account identification" : undefined}>
          <div className={styles.profileCard}>
            <Avatar name={user.fullName} size={88} />
            {api ? <strong>Company User ID: {publicId}</strong> : <h2 className={styles.profileName}>{user.fullName}</h2>}
            <div className={styles.badgeRow}>
              <RoleBadge role={user.role} />
              {status}
            </div>
            {!api && <>
            <hr className={styles.divider} />
            <div className={styles.fullWidth}>
              <DescriptionList
                items={[
                  { label: 'User ID', value: publicId },
                  { label: 'Email', value: email },
                  { label: 'Estate', value: estateValue(detail) },
                  user.role === 'FIELD_WORKER'
                    ? { label: 'Mobile sync', value: 'Separate from review status' }
                    : { label: 'Scope type', value: user.role === 'ADMINISTRATOR' ? 'All estates' : 'Estate-level scope' },
                  { label: 'Created', value: created },
                ]}
              />
            </div>
            </>}
          </div>
        </Card>
        <div className={styles.stack}>
          <Tabs items={api ? TABS.filter(t => t.id === 'overview' || t.id === 'scope') : TABS} value={tab} onChange={setTab} label="User sections" idBase="user-detail" />
          <div {...tabPanelProps('user-detail', tab)} className={styles.stack}>
            {api ? <>
              {tab === 'overview' && (
                <Card title="Personal and staff information" className={styles.accountSection}>
                  <DescriptionList columns={2} items={[
                    { label: 'Registered email', value: email },
                    { label: 'Employee ID', value: employeeId },
                  ]} />
                </Card>
              )}
              {(tab === 'overview' || tab === 'scope') && live && (
                <Card title="Organization assignments" className={styles.accountSection}>
                  {user.role === 'ADMINISTRATOR' ? 'Not applicable' : <>
                    <DescriptionList items={[{ label: 'Estate / division', value: <AssignedScope live={live} id={user.id} /> }]} />
                    {(can('identity.organization.manage') || user.role === 'SUPERVISOR') && <Link className={styles.link} to={userPath(user.id) + '/scope'}>Manage scopes</Link>}
                  </>}
                </Card>
              )}
              {tab === 'overview' && live && <>
                <Card title="Account information">
                  <DescriptionList columns={2} items={[
                    { label: 'Created', value: formatDateTime(detail.createdAt) },
                    { label: 'Status', value: status },
                  ]} />
                </Card>
                <Assigned live={live} id={user.id} />
                <AccountActions live={live} target={detail} />
              </>}
            </> : <PreviewSections detail={detail} tab={tab} />}
          </div>
        </div>
      </div>
    </>
}
