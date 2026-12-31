import {useEstates, useViewer} from '../../services/queries'
import {AlertCount,Events} from './LivePanels'
import { useQuery } from '@tanstack/react-query'
import type { Statistics } from '../../../infrastructure/liveManagement'
import { Link, useNavigate } from 'react-router'
import { BarList, Button, ButtonLink, Card, DataTable, KpiCard, PageHeader, Skeleton, usePageBreadcrumbs } from '@/shared/components'
import { ROLE_LABELS, type UserRole } from '@/shared/types'
import { RULE_TEMPLATES, enabledRuleCount } from '../../../domain/configuration'
import type { AdminDashboard, EstateSummary } from '../../../domain/models'
import { shortEstateName } from '../../../domain/scope'
import { StatusBadge } from '../../components/common'
import { estatePath, useExportAction } from '../../components/helpers'
import { useAdminDashboard, useConfiguration, useSecurityAlerts } from '../../services/queries'
import { useIdentityServices } from '../../services/identityServices'
import { ActivationSummaryCard } from './dashboard/ActivationSummaryCard'
import { AdministrativeActivityCard } from './dashboard/AdministrativeActivityCard'
import { AttentionCard } from './dashboard/AttentionCard'
import { ConfigurationSummaryCard } from './dashboard/ConfigurationSummaryCard'
import { QuickActionsCard } from './dashboard/QuickActionsCard'
import { PendingActionsCard } from './dashboard/PendingActionsCard'
import { SectionBoundary } from './dashboard/SectionBoundary'
import { SecurityAlertsCard } from './dashboard/SecurityAlertsCard'
import styles from '../../components/identity.module.css'
import dashboardStyles from './dashboard/AdminDashboard.module.css'

/** ID-02 "Users by role" bar colours. */
const ROLE_COLOR: Record<UserRole, string> = {
  FIELD_WORKER: '#2e7d32',
  SUPERVISOR: '#7cb342',
  DISEASE_EXPERT: '#4f9d69',
  ADMINISTRATOR: '#1f5a2e',
  REPORTING_USER: '#8bc34a',
}

/** Estate bar colours, in estate order (as on ID-09). */

const headerDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Colombo',
})

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** A KPI whose source has no contract yet: shown as not reported, never as zero. */
const NOT_REPORTED = '—'

function KpiRow({ data }: { data: AdminDashboard | Statistics }) {
  const {live:service}=useIdentityServices()
 const alerts = useSecurityAlerts(!service)
  const configuration = useConfiguration(!service)
  const inactiveUsers = data.totalUsers - data.activeUsers
  const live = 'estateCount' in data
  const activeEstates = live ? data.estateCount : data.estates.filter((estate) => estate.status === 'active').length
  const inactiveDivisions = live ? null : data.divisionCount - data.activeDivisionCount
  const alertCount = live ? null : alerts.data ? alerts.data.alerts.length : null
  const enabledRules = live ? null : configuration.data ? enabledRuleCount(configuration.data.current.document) : null
  return (
    <div className={live ? styles.dashboardMetrics : styles.kpiRow}>
      <Link to="/admin/users?status=all" className={styles.kpiLink}>
        <KpiCard label="Total users" value={data.totalUsers} caption={`${plural(data.usersByRole.filter((row) => row.count > 0).length, 'role')} in use`} icon="users" tone="info" />
      </Link>
      <Link to="/admin/users?status=active" className={styles.kpiLink}>
        <KpiCard
          label="Active users"
          value={data.activeUsers}
          caption={live ? "Enabled accounts" : inactiveUsers === 0 ? 'All accounts active' : `${inactiveUsers} inactive`}
          icon="users"
          tone="success"
        />
      </Link>
      <Link to="/admin/estates" className={styles.kpiLink}>
        <KpiCard
          label={live ? 'Total estates' : 'Active estates'}
          value={activeEstates}
          caption={live ? 'Registered estates' : `of ${plural(data.estates.length, 'estate')} · ${data.estates.map((estate) => shortEstateName(estate.name)).join(' · ')}`}
          icon="map"
          tone="info"
        />
      </Link>
      <Link to="/admin/divisions" className={styles.kpiLink}>
        <KpiCard
          label="Total divisions"
          value={data.divisionCount}
          caption={live ? 'Registered divisions' : inactiveDivisions === 0 ? 'All divisions active' : `${inactiveDivisions} inactive`}
          icon="layers"
          tone="purple"
        />
      </Link>
      <Link to="/admin/device-sessions" className={styles.kpiLink}>
        <KpiCard
          label={live ? 'Active sessions' : 'Active device sessions'}
          value={live ? data.activeSessions : data.activeDeviceSessions}
          caption={live ? 'All users, view my sessions' : `${plural(data.revokedSessionsThisWeek, 'session')} revoked this week`}
          icon="phone"
          tone="warning"
        />
      </Link>
      {!live && <a href="#attention" className={styles.kpiLink} onClick={(event) => {
        event.preventDefault()
        const target = document.getElementById('attention')
        target?.scrollIntoView({ block: 'start' })
        target?.focus({ preventScroll: true })
      }}>
        <KpiCard
          label="Accounts requiring attention"
          value={live ? NOT_REPORTED : data.attention.length}
          caption={live ? 'Unavailable' : data.attention.length === 0 ? 'Nothing waiting' : 'See the list below'}
          icon="alert"
          tone="warning"
        />
      </a>}
      <Link to="/admin/security" className={styles.kpiLink}>
        {service?<AlertCount live={service}/>:<KpiCard
          label="Security alerts"
          value={alertCount ?? NOT_REPORTED}
          caption={live?"See personal alerts below":alerts.isPending ? 'Loading…' : alertCount === null ? 'Not reported by the source' : `${plural(alertCount, 'alert')} recorded`}
          icon="shield"
          tone="purple"
        />}
      </Link>
      {!live && <Link to="/admin/settings?tab=rules" className={styles.kpiLink}>
        <KpiCard
          label="Enabled business rules"
          value={enabledRules ?? NOT_REPORTED}
          caption={live?"Rules unavailable":configuration.isPending ? 'Loading…' : enabledRules === null ? 'Configuration not available' : `of ${RULE_TEMPLATES.length} templates · not evaluated yet`}
          icon="filter"
          tone="success"
        />
      </Link>}
    </div>
  )
}

function KpiSkeleton() {
  return (
    <div className={styles.dashboardMetrics} aria-busy="true" aria-label="Loading">
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <Card key={index}>
          <Skeleton width="50%" height={14} />
          <Skeleton width="30%" height={28} />
          <Skeleton width="70%" height={12} />
        </Card>
      ))}
    </div>
  )
}

/**
 * ID-02 Administrator Dashboard (Figma 14:8). Every figure is derived from a recorded
 * source; a source without a contract is shown as not reported, never as zero.
 */
export function AdminDashboardPage() {
  usePageBreadcrumbs([{ label: 'Administration', to: '/admin' }, { label: 'Dashboard' }])
  const { live } = useIdentityServices()
  const preview = useAdminDashboard(!live)
  const statistics = useQuery({ queryKey: ['identity','statistics'], enabled: !!live, queryFn: () => live!.statistics() })
  const query = live ? statistics : preview
  const { clock, demo } = useIdentityServices()
  const exportAction = useExportAction('dashboard')

  const date = headerDate.format(clock.now()).replace(',', '')

  return (
    <div className={styles.workspace}>
      <PageHeader
        title="Administrator Dashboard"
        subtitle={`Identity, security, access and estate administration overview · ${demo ? `Demonstration reference date ${date}` : date}`}
        actions={
          <>
            {!live && <Button variant="secondary" icon="download" onClick={exportAction.run} loading={exportAction.pending}>
              Export
            </Button>}
            <ButtonLink to="/admin/users/new" icon="plus">
              Create user
            </ButtonLink>
          </>
        }
      />

      {query.isPending ? (
        <KpiSkeleton />
      ) : (
        <SectionBoundary queries={[query]} unavailable="Dashboard counts unavailable.">
          {() => <KpiRow data={query.data!} />}
        </SectionBoundary>
      )}

      <QuickActionsCard />

      {!live && <div className={dashboardStyles.row2}><SecurityAlertsCard securityLink /><PendingActionsCard /></div>}

      <div className={live ? styles.securitySections : dashboardStyles.row3}>
        <Card title="Users by role" aria-label="Users by role" className={dashboardStyles.section}>
          {live && statistics.isSuccess && <Link className={styles.link} to="/admin/users?status=pending">{statistics.data.pendingUsers} pending activation</Link>}
          <SectionBoundary queries={[query]} unavailable="Role counts unavailable.">
            {() => (
              <BarList
                label="Users by role"
                items={query.data!.usersByRole.map(({ role, count }) => ({ id: role, label: ROLE_LABELS[role], value: count, color: ROLE_COLOR[role] }))}
              />
            )}
          </SectionBoundary>
        </Card>
        {!live && <ActivationSummaryCard />}
        <Card
          title="Estate coverage"
          aria-label="Estate coverage"
          className={dashboardStyles.section}
          action={
            <Link to="/admin/estates" className={styles.link}>
              View estates
            </Link>
          }
        >
{live?<LiveCoverage/>:<SectionBoundary queries={[preview]} unavailable="Estate coverage unavailable.">{()=><Coverage estates={preview.data!.estates}/>}</SectionBoundary>}
        </Card>
      </div>

      <div className={live ? styles.stack : dashboardStyles.mainSide}>
        {live?<Events live={live}/>:<AdministrativeActivityCard />}
        {!live && <ConfigurationSummaryCard />}
      </div>

      {!live && <div id="attention" tabIndex={-1}><AttentionCard /></div>}
    </div>
  )
}

function LiveCoverage(){
const {can, profile}=useViewer()
const enabled=can('identity.organization.manage')
const q=useEstates(enabled)
if(!enabled) return <p>{profile.isPending ? 'Checking access...' : 'Estate coverage requires organization management access.'}</p>
return q.isError?<p role="alert">Estate coverage unavailable.</p>:q.isPending?<p>Loading estates...</p>:q.data.length?<Coverage estates={q.data}/>:<p>No estates registered.</p>}
function Coverage({estates}:{estates:readonly EstateSummary[]}){
const navigate=useNavigate()
return (<>

                <DataTable<EstateSummary>
                  caption="Estate coverage"
                  rows={estates}
                  rowKey={(estate) => estate.id}
                  onRowActivate={(estate) => navigate(estatePath(estate.id))}
                  columns={[
                    { id: 'estate', header: 'Estate', cell: (estate) => <span className={styles.idStrong}>{shortEstateName(estate.name)}</span> },
                    { id: 'divisions', header: 'Divisions', cell: (estate) => estate.divisionCount },
                    { id: 'status', header: 'Status', cell: (estate) => <StatusBadge status={estate.status} /> },
                  ]}
                />
              </>)}
