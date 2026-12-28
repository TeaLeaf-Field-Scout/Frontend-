import { Link, useNavigate } from 'react-router'
import {
  Badge,
  BarList,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  KpiCard,
  PageHeader,
  usePageBreadcrumbs,
  useToast,
} from '@/shared/components'
import { Icon } from '@/shared/design-system'
import type { CaseRecord } from '../../domain/models'
import { CaseStatusBadge, CasesQueryBoundary } from '../components/badges'
import sharedStyles from '../components/cases.module.css'
import {
  casesErrorText,
  casesPaths,
  formatCaseDate,
  formatCaseDateTime,
} from '../components/format'
import { CaseIdLink } from '../components/parts'
import { useCasesActions, useCasesWorkspace } from '../services/queries'
import styles from './styles/ExpertDashboardPage.module.css'

const STATUS_BAR_COLORS = {
  awaitingDiagnosis: '#e2a62f',
  pendingLink: '#2c9a8e',
  diagnosed: '#2e7d32',
  closed: '#6b7a72',
} as const

const MAX_ATTENTION_ITEMS = 4
const DEFAULT_CATALOG_VERSION = 1
const MIN_DISTRIBUTION_MAX = 1
const PENDING_REFERRAL_STATUS = 'pending_case_link' as const
const AWAITING_DIAGNOSIS_STATUS = 'awaiting_diagnosis' as const
const ACTIVE_CATALOG_STATUS = 'Active' as const
const DRAFT_DISEASE_STATUS = 'draft' as const
const NOT_RECORDED_LABEL = 'Not recorded'

const KPI_CARDS = [
  {
    label: 'Total cases',
    key: 'totalCases',
    icon: 'inbox',
    tone: 'info',
    to: casesPaths.assigned,
  },
  {
    label: 'Pending case links',
    key: 'pendingLinkCount',
    icon: 'link',
    tone: 'warning',
    to: casesPaths.referrals,
  },
  {
    label: 'Awaiting diagnosis',
    key: 'awaitingDiagnosisCount',
    icon: 'clock',
    tone: 'purple',
    to: `${casesPaths.assigned}?tab=awaiting_diagnosis`,
  },
  {
    label: 'Diagnosed',
    key: 'diagnosedCount',
    icon: 'check',
    tone: 'success',
    to: `${casesPaths.assigned}?tab=diagnosed`,
  },
  {
    label: 'Closed',
    key: 'closedCount',
    icon: 'archive',
    tone: 'info',
    to: `${casesPaths.assigned}?tab=closed`,
  },
] as const

/**
 * CASE-01: Expert Dashboard.
 * Displays derived KPIs, case status distribution, needs-attention queue,
 * awaiting-diagnosis action table, and notifications.
 */
export function ExpertDashboardPage() {
  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Expert Dashboard' },
  ])
  const navigate = useNavigate()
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
          (referral) => referral.status === PENDING_REFERRAL_STATUS,
        )
        const awaitingCases = workspace.cases.filter(
          (record) => record.status === AWAITING_DIAGNOSIS_STATUS,
        )
        const unreadCount = workspace.notifications.filter(
          (notification) => !notification.read,
        ).length
        const activeCatalog = workspace.catalogVersions.find(
          (version) => version.status === ACTIVE_CATALOG_STATUS,
        )
        const nextVersion = (activeCatalog?.versionNumber ?? DEFAULT_CATALOG_VERSION) + 1

        const distributionItems = [
          {
            id: 'awaiting_diagnosis',
            label: 'Awaiting diagnosis',
            value: workspace.kpi.awaitingDiagnosisCount,
            color: STATUS_BAR_COLORS.awaitingDiagnosis,
          },
          {
            id: 'pending_link',
            label: 'Pending link',
            value: workspace.kpi.pendingLinkCount,
            color: STATUS_BAR_COLORS.pendingLink,
          },
          {
            id: 'diagnosed',
            label: 'Diagnosed',
            value: workspace.kpi.diagnosedCount,
            color: STATUS_BAR_COLORS.diagnosed,
          },
          {
            id: 'closed',
            label: 'Closed',
            value: workspace.kpi.closedCount,
            color: STATUS_BAR_COLORS.closed,
          },
        ]

        const attentionItems = [
          ...pendingReferrals.map((referral) => ({
            id: referral.referralId,
            title: `${referral.referralId} pending case link`,
            detail: `${referral.observationId} · ${referral.estateId} · ${referral.divisionId}`,
            to: casesPaths.referral(referral.referralId),
          })),
          ...workspace.diseases
            .filter(
              (disease) =>
                disease.status === DRAFT_DISEASE_STATUS ||
                disease.draftRevision !== undefined,
            )
            .map((disease) => ({
              id: disease.id,
              title: `${disease.code} · ${disease.name} (v${nextVersion} draft)`,
              detail: 'Review staged draft before publishing',
              to: casesPaths.disease(disease.id),
            })),
        ]

        return (
          <main className={sharedStyles.page}>
            <PageHeader
              title="Expert Dashboard"
              subtitle={`Overview of your assigned cases and referrals${activeCatalog ? ` · Catalog v${activeCatalog.versionNumber}` : ''}`}
              actions={(
                <div className={sharedStyles.actionsInline}>
                  <ButtonLink variant="secondary" icon="book" to={casesPaths.catalog}>
                    Disease Catalog
                  </ButtonLink>
                  <ButtonLink icon="inbox" to={casesPaths.assigned}>
                    Assigned Cases
                  </ButtonLink>
                </div>
              )}
            />

            <div className={styles.kpiGrid}>
              {KPI_CARDS.map((card) => (
                <Link key={card.key} to={card.to} className={sharedStyles.kpiLink}>
                  <KpiCard
                    label={card.label}
                    value={workspace.kpi[card.key]}
                    icon={card.icon}
                    tone={card.tone}
                  />
                </Link>
              ))}
            </div>

            <div className={sharedStyles.split}>
              <Card title="Case status distribution" className={sharedStyles.wideBars}>
                <BarList
                  label="Case status distribution"
                  max={Math.max(
                    MIN_DISTRIBUTION_MAX,
                    ...distributionItems.map((item) => item.value),
                  )}
                  items={distributionItems}
                />
              </Card>

              <Card title="Needs your attention">
                {attentionItems.length === 0 ? (
                  <EmptyState
                    title="Nothing needs your attention"
                    message="Pending referral links and staged catalog drafts appear here."
                    icon="check"
                  />
                ) : (
                  <ul className={sharedStyles.attentionList}>
                    {attentionItems.slice(0, MAX_ATTENTION_ITEMS).map((item) => (
                      <li key={item.id}>
                        <Link className={sharedStyles.attentionLink} to={item.to}>
                          <span>
                            <span className={sharedStyles.attentionTitle}>{item.title}</span>
                            <span className={sharedStyles.attentionDetail}>{item.detail}</span>
                          </span>
                          <Icon name="right" size={16} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <Card
              title="Awaiting your diagnosis"
              action={(
                <Link
                  className={sharedStyles.idLink}
                  to={`${casesPaths.assigned}?tab=awaiting_diagnosis`}
                >
                  View queue
                </Link>
              )}
            >
              <DataTable<CaseRecord>
                caption="Cases awaiting expert diagnosis"
                rows={awaitingCases}
                rowKey={(row) => row.id}
                onRowActivate={(row) => void navigate(casesPaths.case(row.id))}
                empty={<EmptyState title="No cases awaiting diagnosis" icon="check" />}
                columns={[
                  {
                    id: 'caseId',
                    header: 'Case',
                    cell: (row) => (
                      <CaseIdLink to={casesPaths.case(row.id)}>{row.id}</CaseIdLink>
                    ),
                  },
                  {
                    id: 'observation',
                    header: 'Observation',
                    cell: (row) => `${row.observationId} · ${row.referralId}`,
                  },
                  {
                    id: 'division',
                    header: 'Division',
                    cell: (row) => `${row.divisionId} (${row.estateId})`,
                  },
                  {
                    id: 'suspected',
                    header: 'Suspected disease',
                    cell: (row) => {
                      const disease = workspace.diseases.find(
                        (item) => item.id === row.suspectedDiseaseId,
                      )
                      return disease
                        ? `${disease.name} (${disease.code})`
                        : (row.suspectedDiseaseId ?? NOT_RECORDED_LABEL)
                    },
                  },
                  {
                    id: 'referred',
                    header: 'Referred',
                    cell: (row) =>
                      row.timeline[0]?.occurredAt
                        ? formatCaseDate(row.timeline[0].occurredAt)
                        : NOT_RECORDED_LABEL,
                  },
                  {
                    id: 'status',
                    header: 'Status',
                    cell: (row) => <CaseStatusBadge status={row.status} />,
                  },
                  {
                    id: 'action',
                    header: 'Action',
                    align: 'end',
                    cell: (row) => (
                      <Link
                        className={sharedStyles.idLink}
                        to={casesPaths.case(row.id)}
                        onClick={(event) => event.stopPropagation()}
                      >
                        Open →
                      </Link>
                    ),
                  },
                ]}
              />
            </Card>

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
                    icon="bell"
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
