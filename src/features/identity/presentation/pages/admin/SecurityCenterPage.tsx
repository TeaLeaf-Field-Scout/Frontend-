import { AlertFeed } from './LivePanels'
import { localDateTime as formatDateTime, localTime as formatTime } from '../../components/helpers'
import { PersonalActivity } from '../account/ProfilePage'
import {useIdentityServices} from '../../services/identityServices'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  DataTable,
  KpiCard,
  PageHeader,
  Tabs,
  tabPanelProps,
  usePageBreadcrumbs,
  type TabItem,
} from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { formatDate } from '@/shared/utilities/format'
import { unreportedAlertKinds, type SecurityAlertKind } from '../../../domain/adminDashboard'
import type { IdentityUser, OpenRecovery } from '../../../domain/models'
import { StatusBadge } from '../../components/common'
import { scopeLabel, useDemoWording, userPath } from '../../components/helpers'
import { useOwnSessions, usePersonalAlerts, usePersonalHistory, usePersonalProfile, useAdminDashboard, useDeviceSessions, useSecurityAlerts, useUsers } from '../../services/queries'
import styles from '../../components/identity.module.css'
import { ALERT_KIND_LABELS } from './dashboard/dashboardLabels'
import { SectionBoundary } from './dashboard/SectionBoundary'
import { SecurityAlertsCard } from './dashboard/SecurityAlertsCard'

type SecurityTab = 'overview' | 'events' | 'logins' | 'devices'

const SECURITY_TABS: readonly TabItem<SecurityTab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'events', label: 'Security Events' },
  { id: 'logins', label: 'Login History' },
  { id: 'devices', label: 'Active Sessions' },
]

const LEGACY_TABS: Record<string, SecurityTab> = {
  mfa: 'overview', authentication: 'overview', accounts: 'overview', policies: 'overview', audit: 'events',
}

function securityTab(value: string | null): SecurityTab {
  if (SECURITY_TABS.some((tab) => tab.id === value)) return value as SecurityTab
  return value && Object.hasOwn(LEGACY_TABS, value) ? LEGACY_TABS[value] : 'overview'
}

/** Live panels are personal. Administrative fixture summaries stay in demo mode. */
export function SecurityCenterPage() {
  usePageBreadcrumbs([{ label: 'Administration', to: '/admin' }, { label: 'Security Center' }])
  const { demo } = useDemoWording()
  const [params, setParams] = useSearchParams()
  const { live } = useIdentityServices()
  const tab = securityTab(params.get('tab'))

  return (
    <div className={styles.workspace}>
      <PageHeader
        title="Security Center"
        subtitle={demo ? "Demonstration data." : "Review your account protection, sign-ins and active sessions."}
      />
      <Tabs
        items={SECURITY_TABS}
        value={tab}
        onChange={(next) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true })}
        label="Security Center sections"
        idBase="security"
      />
      <div {...tabPanelProps('security', tab)} className={styles.stack}>
        {tab === 'overview' && <OverviewTab />}
        {tab === 'logins' && (live
          ? <PersonalActivity live={live} loginsOnly />
          : <p role="status">Successful sign-in history is unavailable in demonstration mode.</p>)}
        {tab === 'devices' && (live ? <Card title="Active Sessions">
          <p>View your current session, check expiry times and sign out other sessions.</p>
          <Link className={styles.link} to="/admin/device-sessions">Manage active sessions</Link>
        </Card> : <DeviceSecurityTab />)}
        {tab === 'events' && (live ? <AlertFeed live={live} /> :
          <>
            <SecurityAlertsCard />
            <Link className={styles.link} to="/admin/audit-logs">View administrative audit logs</Link>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------------------

function OverviewTab() {
  const { live } = useIdentityServices()
  const users = useUsers(!live)
  const dashboard = useAdminDashboard(!live)
  const sessions = useDeviceSessions(!live)
  const profile = usePersonalProfile()
  const { query: alerts } = usePersonalAlerts(live)
  const history = usePersonalHistory()
  const own = useOwnSessions()

  if (live) {
    const enrolled = profile.isSuccess ? profile.data.mfaEnrolled : undefined
    const mfa = profile.isPending ? 'Loading...' : enrolled == null ? 'Unavailable' : enrolled ? 'Enrolled' : 'Not enrolled'
    const latest = history.isSuccess ? history.data.items[0] : undefined
    const last = latest && 'signedInAt' in latest ? latest.signedInAt : undefined
    const current = own.isSuccess ? own.data.current : undefined
    const failed = [profile, alerts, history, own].filter(query => query.isError)
    return (
      <>
        <div className={styles.securityMetrics} aria-busy={[profile, alerts, history, own].some(q => q.isPending)}>
          <KpiCard label="MFA enrollment" icon="lock" tone="purple" value={<Badge tone={enrolled ? 'success' : 'neutral'}>{mfa}</Badge>} />
          <Link className={styles.kpiLink} to="/admin/device-sessions">
            <KpiCard label="Active sessions" icon="phone" tone="success"
              value={own.isSuccess ? own.data.sessions.length : own.isPending ? 'Loading...' : 'Unavailable'} />
          </Link>
          <Link className={styles.kpiLink} to="?tab=events">
            <KpiCard label="Unread security alerts" icon="shield" tone="warning"
              value={alerts.isSuccess ? alerts.data.unreadCount : alerts.isPending ? 'Loading...' : 'Unavailable'} />
          </Link>
          <Link className={styles.kpiLink} to="?tab=logins">
            <KpiCard label="Last successful login" icon="refresh" tone="info"
              value={last ? <time dateTime={last}>{formatDate(last)}</time> : history.isPending ? 'Loading...' : history.isError ? 'Unavailable' : 'None recorded'}
              caption={last && formatTime(last)} />
          </Link>
        </div>
        {failed.length > 0 && <div role="alert">Some account information is unavailable.{' '}
          <Button variant="secondary" onClick={() => failed.forEach(q => void q.refetch())}>Retry unavailable details</Button>
        </div>}
        <div className={styles.securitySections}>
          <Card title="Account protection">
            <div className={styles.securityInfo}>
              <Link className={styles.link} to="/profile" state={{ section: 'security' }}>Change password</Link>
              <Link className={styles.link} to="/profile">Manage profile</Link>
            </div>
          </Card>
          <Card title="Current session">
            <p className={styles.caption}>Sri Lanka time (UTC+05:30)</p>
            <div className={styles.securityInfo}>
              {current ? <>
                <p>Started <time dateTime={current.createdAt}>{formatDateTime(current.createdAt)}</time></p>
                <p>Expires <time dateTime={current.expiresAt}>{formatDateTime(current.expiresAt)}</time></p>
              </> : <p role="status">{own.isPending ? 'Checking session...' : 'Session details unavailable.'}</p>}
              <Link className={styles.link} to="/admin/device-sessions">Manage active sessions</Link>
            </div>
          </Card>
        </div>
      </>
    )
  }

  return (
    <>
      <SectionBoundary queries={[users, dashboard, sessions]} unavailable="The Identity service does not provide account and session figures yet, so none are shown.">
        {() => {
          const all = users.data!
          const inactive = all.filter((user) => user.status === 'inactive').length
          const administrators = all.filter((user) => user.role === 'ADMINISTRATOR')
          const activeSessions = sessions.data!.filter((session) => session.status === 'active').length
          const revokedSessions = sessions.data!.filter((session) => session.status === 'revoked').length
          const recoveries = dashboard.data!.openRecoveries.length
          return (
            <div className={styles.kpiRow}>
              <Link to="/admin/users?status=inactive" className={styles.kpiLink}>
                <KpiCard label="Inactive accounts" value={inactive} caption={`of ${all.length} accounts`} icon="users" tone="info" />
              </Link>
              <Link to="/admin/users?role=ADMINISTRATOR" className={styles.kpiLink}>
                <KpiCard label="Administrators requiring MFA" value={administrators.length} caption="Enrollment status not reported" icon="lock" tone="purple" />
              </Link>
              <Link to="/admin/security?tab=devices" className={styles.kpiLink}>
                <KpiCard label="Open recovery requests" value={recoveries} caption="Controlled device-session recovery" icon="refresh" tone="warning" />
              </Link>
              <Link to="/admin/device-sessions" className={styles.kpiLink}>
                <KpiCard label="Active device sessions" value={activeSessions} caption={`${revokedSessions} revoked`} icon="phone" tone="success" />
              </Link>
            </div>
          )
        }}
      </SectionBoundary>
      <AccountSecuritySection />
    </>
  )
}

// ---------------------------------------------------------------------------------------
// Account security (Security Overview)
// ---------------------------------------------------------------------------------------

/** Alert kinds about accounts (sign-ins and lockouts), reported or not by the source. */
const ACCOUNT_ALERT_KINDS: readonly SecurityAlertKind[] = ['account_locked', 'failed_sign_in']

function AccountSecuritySection() {
  const users = useUsers()
  const alerts = useSecurityAlerts()
  const navigate = useNavigate()
  const { demo } = useDemoWording()

  return (
    <>
      <Card title="Locked accounts and failed sign-ins" aria-label="Locked accounts and failed sign-ins">
        <SectionBoundary queries={[alerts]} unavailable="The Identity service does not report sign-in or lockout events yet. None are shown until it does.">
          {() => {
            const unreported = unreportedAlertKinds(alerts.data!)
            return (
              <ul className={styles.noteList}>
                {ACCOUNT_ALERT_KINDS.map((kind) => {
                  const label = ALERT_KIND_LABELS[kind]
                  const count = alerts.data!.alerts.filter((alert) => alert.kind === kind).length
                  return (
                    <li key={kind}>
                      <strong>{label.title}:</strong>{' '}
                      {unreported.includes(kind) ? `not reported by ${demo ? 'the demonstration data' : 'the Identity service'}` : count === 0 ? 'none recorded' : `${count} recorded`}
                    </li>
                  )
                })}
              </ul>
            )
          }}
        </SectionBoundary>
      </Card>

      <Card title="Inactive account review" aria-label="Inactive account review" action={<Link to="/admin/users?status=inactive" className={styles.link}>Open in User Management</Link>}>
        <SectionBoundary queries={[users]} unavailable="User accounts are not available yet: the Identity service is not connected.">
          {() => (
            <DataTable<IdentityUser>
              caption="Inactive accounts"
              rows={users.data!.filter((user) => user.status === 'inactive')}
              rowKey={(user) => user.id}
              onRowActivate={(user) => navigate(userPath(user.id))}
              empty={<p className={styles.caption}>Every account is active.</p>}
              columns={[
                {
                  id: 'user',
                  header: 'User',
                  cell: (user) => (
                    <span className={styles.stackTight}>
                      <span>{user.fullName}</span>
                      <span className={styles.muted}>{user.id}</span>
                    </span>
                  ),
                },
                { id: 'role', header: 'Role', cell: (user) => ROLE_LABELS[user.role] },
                { id: 'scope', header: 'Scope', cell: (user) => <span className={styles.muted}>{scopeLabel(user)}</span> },
                { id: 'status', header: 'Status', cell: (user) => <StatusBadge status={user.status} /> },
                {
                  id: 'review',
                  header: 'Review',
                  cell: (user) => (
                    <Link to={userPath(user.id)} className={styles.link} onClick={(event) => event.stopPropagation()} aria-label={`Review account of ${user.fullName}`}>
                      Review account
                    </Link>
                  ),
                },
              ]}
            />
          )}
        </SectionBoundary>
        <p className={styles.caption}>Accounts are activated and disabled from the user’s page, with confirmation and an audit record.</p>
      </Card>

    </>
  )
}

// ---------------------------------------------------------------------------------------
// Device security
// ---------------------------------------------------------------------------------------

function DeviceSecurityTab() {
  const dashboard = useAdminDashboard()
  const sessions = useDeviceSessions()
  return (
    <>
      <SectionBoundary queries={[sessions]} unavailable="Device sessions come from an Identity service that is not connected yet, so no figures are shown.">
        {() => {
          const all = sessions.data!
          const count = (status: string) => all.filter((session) => session.status === status).length
          return (
            <div className={styles.kpiRow}>
              <Link to="/admin/device-sessions" className={styles.kpiLink}>
                <KpiCard label="Active device sessions" value={count('active')} caption={`of ${all.length} recorded sessions`} icon="phone" tone="success" />
              </Link>
              <Link to="/admin/device-sessions" className={styles.kpiLink}>
                <KpiCard label="Revoked device sessions" value={count('revoked')} caption="Revoked by an Administrator" icon="lock" tone="warning" />
              </Link>
              <Link to="/admin/device-sessions" className={styles.kpiLink}>
                <KpiCard label="Signed out" value={count('signed_out')} caption="Ended on the device" icon="logout" tone="info" />
              </Link>
            </div>
          )
        }}
      </SectionBoundary>
      <Card title="Account recovery requests" aria-label="Account recovery requests">
        <SectionBoundary queries={[dashboard]} unavailable="Recovery requests come from an Identity service that is not connected yet.">
          {() => (
            <DataTable<OpenRecovery>
              caption="Open recovery requests"
              rows={dashboard.data!.openRecoveries}
              rowKey={(recovery) => recovery.id}
              empty={<p className={styles.caption}>No recovery is waiting.</p>}
              columns={[
                { id: 'id', header: 'Request', cell: (recovery) => <span className={styles.idStrong}>{recovery.id}</span> },
                {
                  id: 'employee',
                  header: 'Employee',
                  cell: (recovery) => (
                    <span className={styles.stackTight}>
                      <span>{recovery.employee.fullName}</span>
                      <span className={styles.muted}>
                        {recovery.employee.id} · {ROLE_LABELS[recovery.employee.role]}
                      </span>
                    </span>
                  ),
                },
                { id: 'session', header: 'Device session', cell: (recovery) => recovery.sessionId },
                { id: 'requested', header: 'Requested', cell: (recovery) => <span className={styles.muted}>{formatDateTime(recovery.requestedAt)} · {recovery.requestedBy.fullName}</span> },
                {
                  id: 'continue',
                  header: 'Action',
                  cell: (recovery) => (
                    <Link to={`/admin/device-sessions/${recovery.sessionId}/recovery`} className={styles.link} aria-label={`Continue recovery ${recovery.id}`}>
                      Continue recovery
                    </Link>
                  ),
                },
              ]}
            />
          )}
        </SectionBoundary>
        <p className={styles.caption}>Only controlled device-session recovery is recorded today. Password and MFA recovery requests are not reported yet.</p>
      </Card>
    </>
  )
}
