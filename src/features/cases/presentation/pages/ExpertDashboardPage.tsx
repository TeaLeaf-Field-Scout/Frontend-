import { Link } from 'react-router'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  KpiCard,
  PageHeader,
  useToast,
} from '@/shared/components'
import { CasesQueryBoundary } from '../components/badges'
import sharedStyles from '../components/cases.module.css'
import {
  casesErrorText,
  casesPaths,
  formatCaseDateTime,
} from '../components/format'
import { useCasesActions, useCasesWorkspace } from '../services/queries'
import styles from './styles/ExpertDashboardPage.module.css'

const KPI_CARDS = [
  {
    label: 'Total cases',
    key: 'totalCases',
    icon: 'inbox',
    tone: 'info',
  },
  {
    label: 'Pending case links',
    key: 'pendingLinkCount',
    icon: 'send',
    tone: 'warning',
  },
  {
    label: 'Awaiting diagnosis',
    key: 'awaitingDiagnosisCount',
    icon: 'eye',
    tone: 'purple',
  },
  {
    label: 'Diagnosed',
    key: 'diagnosedCount',
    icon: 'check',
    tone: 'success',
  },
  {
    label: 'Closed',
    key: 'closedCount',
    icon: 'archive',
    tone: 'info',
  },
] as const

/** Disease Expert landing dashboard displaying derived KPIs, pending referral links, and notifications. */
export function ExpertDashboardPage() {
  const workspaceQuery = useCasesWorkspace()
  const { markAllNotificationsRead } = useCasesActions()
  const toast = useToast()

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead.mutateAsync()
      toast.show({
        tone: 'success',
        title: 'Notifications marked as read',
        message: 'All notifications have been marked as read.',
      })
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Could not update notifications',
        message: casesErrorText(error),
      })
    }
  }

  return (
    <CasesQueryBoundary query={workspaceQuery} label="expert dashboard">
      {(workspace) => {
        const pendingReferrals = workspace.pendingReferrals.filter(
          (referral) => referral.status === 'pending_case_link',
        )

        const unreadCount = workspace.notifications.filter(
          (notification) => !notification.read,
        ).length

        return (
          <main className={sharedStyles.page}>
            <PageHeader
              title="Expert Dashboard"
              subtitle="Overview of your assigned cases and referrals."
            />

            <div className={styles.kpiGrid}>
              {KPI_CARDS.map((card) => (
                <KpiCard
                  key={card.key}
                  label={card.label}
                  value={workspace.kpi[card.key]}
                  icon={card.icon}
                  tone={card.tone}
                />
              ))}
            </div>

            <div className={styles.dashboardGrid}>
              <Card
                title="Pending case links"
                action={(
                  <Badge tone="warning">
                    {pendingReferrals.length} pending
                  </Badge>
                )}
              >
                {pendingReferrals.length === 0 ? (
                  <EmptyState
                    title="No pending referrals"
                    message="All referral records have been linked to cases."
                    icon="check"
                  />
                ) : (
                  <ul className={sharedStyles.attentionList}>
                    {pendingReferrals.map((referral) => (
                      <li key={referral.referralId}>
                        <Link
                          to={casesPaths.referral(referral.referralId)}
                          className={sharedStyles.attentionLink}
                        >
                          <span className={styles.referralContent}>
                            <span className={sharedStyles.attentionTitle}>
                              {referral.referralId}
                            </span>

                            <span className={sharedStyles.attentionDetail}>
                              Estate: {referral.estateId}
                              {' · '}
                              Division: {referral.divisionId}
                            </span>

                            <span className={sharedStyles.attentionDetail}>
                              Submitted: {formatCaseDateTime(referral.submittedAt)}
                            </span>
                          </span>

                          <Badge tone="warning">Link case</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card
                title="Notifications"
                action={(
                  <Button
                    variant="secondary"
                    icon="check"
                    loading={markAllNotificationsRead.isPending}
                    loadingLabel="Marking as read..."
                    disabled={markAllNotificationsRead.isPending || unreadCount === 0}
                    onClick={() => void handleMarkAllRead()}
                  >
                    Mark all read
                  </Button>
                )}
              >
                {workspace.notifications.length === 0 ? (
                  <EmptyState
                    title="No notifications"
                    message="You don't have any notifications yet."
                    icon="search"
                  />
                ) : (
                  <ul className={sharedStyles.attentionList}>
                    {workspace.notifications.map((notification) => (
                      <li
                        key={notification.id}
                        className={sharedStyles.attentionLink}
                      >
                        <span>
                          <span className={sharedStyles.attentionTitle}>
                            {notification.title}
                          </span>

                          <span className={sharedStyles.attentionDetail}>
                            {formatCaseDateTime(notification.createdAt)}
                          </span>
                        </span>

                        <Badge tone={notification.read ? 'neutral' : 'info'}>
                          {notification.read ? 'Read' : 'Unread'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </main>
        )
      }}
    </CasesQueryBoundary>
  )
}
