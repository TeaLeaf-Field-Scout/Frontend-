import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { BarList, Button, ButtonLink, Card, DataTable, EmptyState, KpiCard, PageHeader, usePageBreadcrumbs } from '@/shared/components'
import { Icon } from '@/shared/design-system'
import { REVIEW_STATUSES, REVIEW_STATUS_LABEL, type ReviewObservation, type ReviewStatus } from '../../domain/models'
import { ageInDays, attentionItems, countBy, isOpenCorrection, isPending, scopedCorrections, scopedDivisionOperations, scopedReferrals, scopedWorkspaceObservations } from '../../domain/rules'
import { correctionQueuePath, observationLinkPath, quarantinePath, referralsPath, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { QueryBoundary, ReviewStatusBadge } from '../components/badges'
import { formatDate, formatLongDate, formatShortDate, reviewPaths } from '../components/format'
import { IdLink } from '../components/parts'
import { useReviewWorkspace } from '../services/queries'
import { useReviewClock } from '../services/useReviewClock'
import styles from '../components/review.module.css'

/** REV-01 "Review status distribution" order and bar colours. */
const DISTRIBUTION: Array<[ReviewStatus, string]> = [
  ['submitted', '#4a86d1'],
  ['resubmitted', '#2c9a8e'],
  ['in_review', '#7e57c2'],
  ['verified', '#2e7d32'],
  ['flagged', '#e04f4f'],
  ['correction_requested', '#e2a62f'],
  ['referred', '#7cb342'],
  ['decision', '#6b7a72'],
]
const DIVISION_COLORS = ['#2e7d32', '#7cb342', '#4f9d69']

function DashboardKpi({ to, children }: { to?: string; children: ReactNode }) {
  return to ? <Link className={styles.kpiLink} to={to}>{children}</Link> : children
}

/** REV-01 Supervisor Dashboard. */
export function ReviewDashboardPage({
  queuePath = reviewPaths.queue,
  preview: requestedPreview = false,
  assignmentPath,
}: { queuePath?: string; preview?: boolean; assignmentPath?: string } = {}) {
  const preview = import.meta.env.DEV && requestedPreview
  usePageBreadcrumbs([{ label: 'Review', to: reviewPaths.dashboard }, { label: 'Dashboard' }])
  const query = useReviewWorkspace()
  const now = useReviewClock()
  const navigate = useNavigate()
  const observationPath = preview ? observationLinkPath : reviewPaths.observation
  const assignmentTo = preview ? assignmentPath : reviewPaths.assignments

  return (
    <QueryBoundary query={query} label="supervisor dashboard">
      {(workspace) => {
        const observations = scopedWorkspaceObservations(workspace)
        const status = countBy(observations, (item) => item.reviewStatus, REVIEW_STATUSES)
        const ids = (filter: (item: ReviewObservation) => boolean) => observations.filter(filter).map((item) => item.id).join(', ')
        const submitted = observations.filter((item) => item.reviewStatus === 'submitted').sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
        const openCorrections = scopedCorrections(workspace).filter((item) => isOpenCorrection(item.status))
        const referrals = scopedReferrals(workspace)
        const attention = attentionItems(workspace)
        const estateLabel = workspace.estates.map((estate) => `${estate.name} (${estate.id})`).join(', ')
        return (
          <div className={styles.page}>
            <PageHeader
              title="Supervisor Dashboard"
              subtitle={`${estateLabel} · ${observations.length} observations in your scope · ${formatLongDate(now)}`}
              actions={
                <>
                  {assignmentTo
                    ? <ButtonLink variant="secondary" icon="download" to={assignmentTo}>Fieldwork Assignments</ButtonLink>
                    : <Button variant="secondary" icon="download" disabled>Fieldwork Assignments</Button>}
                  <ButtonLink icon="inbox" to={queuePath}>
                    Observation Review
                  </ButtonLink>
                </>
              }
            />
            <div className={styles.kpiRow}>
              <Link className={styles.kpiLink} to={`${queuePath}?status=submitted`}>
                <KpiCard label="Awaiting review" value={status.submitted} icon="inbox" tone="info" caption={submitted[0] ? `Submitted · oldest ${formatShortDate(submitted[0].capturedAt)}` : 'Submitted'} />
              </Link>
              <Link className={styles.kpiLink} to={`${queuePath}?status=in_review`}>
                <KpiCard label="In review" value={status.in_review} icon="eye" tone="purple" caption={ids((item) => item.reviewStatus === 'in_review') || 'None'} />
              </Link>
              <DashboardKpi to={preview ? correctionQueuePath : reviewPaths.corrections}>
                <KpiCard label="Open corrections" value={openCorrections.length} icon="edit" tone="warning" caption={openCorrections.map((item) => item.id).join(', ') || 'None'} />
              </DashboardKpi>
              <DashboardKpi to={preview ? referralsPath : reviewPaths.referrals}>
                <KpiCard label="Active referrals" value={referrals.length} icon="send" tone="success" caption={referrals.map((item) => item.id).join(', ') || 'None'} />
              </DashboardKpi>
              <Link className={styles.kpiLink} to={`${queuePath}?status=verified`}>
                <KpiCard label="Verified" value={status.verified} icon="check" tone="success" caption={ids((item) => item.reviewStatus === 'verified') || 'None'} />
              </Link>
            </div>

            <div className={styles.row3}>
              <Card title="Review status distribution" className={styles.wideBars}>
                <BarList
                  label="Review status distribution"
                  max={Math.max(1, ...Object.values(status))}
                  items={DISTRIBUTION.map(([key, color]) => ({ id: key, label: REVIEW_STATUS_LABEL[key], value: status[key], color }))}
                />
              </Card>
              <Card title="Needs your attention">
                {attention.length === 0 ? (
                  <EmptyState title="Nothing needs your attention" message="Open corrections, follow-up flags and quarantine items appear here." icon="check" />
                ) : (
                  <ul className={styles.attention}>
                    {attention.map((item) => {
                      let to: string | undefined = item.to
                      if (preview) {
                        if (item.to.startsWith('/review/observations/')) to = observationPath(item.id)
                        else if (item.to.startsWith('/review/corrections/')) to = reviewPreviewPaths.correction(item.id)
                        else if (item.to.startsWith('/review/quarantine/divisions/')) to = reviewPreviewPaths.divisionQuarantine(item.id)
                        else if (item.to === `${reviewPaths.quarantine}/${item.id}`) to = quarantinePath
                        else to = undefined
                      }
                      const text = (
                        <span>
                            <span className={styles.attentionTitle}>{item.title}</span>
                            <span className={styles.attentionDetail}>{preview ? item.detail.replace('decide approve or reject', 'awaiting supervisor decision') : item.detail}</span>
                        </span>
                      )
                      return (
                        <li key={`${item.id}-${item.title}`}>
                          {to ? <Link className={styles.attentionLink} to={to}>{text}<Icon name="right" size={16} /></Link>
                            : <div className={styles.attentionLink}>{text}</div>}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
              <Card title="Pending by division" className={styles.wideBars}>
                <BarList
                  label="Pending by division"
                  items={scopedDivisionOperations(workspace).divisions.map((division, index) => ({
                    id: JSON.stringify([division.estateId, division.id]),
                    label: `${division.name} (${division.id})${division.operationalStatus === 'restricted' ? ' · Restricted' : ''}`,
                    value: observations.filter((item) => item.estate.id === division.estateId && item.division.id === division.id && isPending(item.reviewStatus)).length,
                    color: DIVISION_COLORS[index % DIVISION_COLORS.length],
                  }))}
                />

              </Card>
            </div>

            <Card
              title="Oldest awaiting review"
              action={
                <Link className={styles.idLink} to={`${queuePath}?status=submitted`}>
                  View queue
                </Link>
              }
            >
              <DataTable<ReviewObservation>
                caption="Oldest awaiting review"
                rows={submitted.slice(0, 3)}
                rowKey={(row) => row.id}
                onRowActivate={preview ? undefined : (row) => navigate(reviewPaths.observation(row.id))}
                empty={<EmptyState title="No observations awaiting review" icon="check" />}
                columns={[
                  { id: 'observation', header: 'Observation', cell: (row) => {
                    const path = observationPath(row.id)
                    return path ? <IdLink to={path}>{row.id}</IdLink> : row.id
                  } },
                  { id: 'division', header: 'Division', cell: (row) => row.division.name },
                  { id: 'disease', header: 'Suspected disease', cell: (row) => row.suspectedDisease.name },
                  { id: 'captured', header: 'Captured', cell: (row) => formatDate(row.capturedAt) },
                  { id: 'age', header: 'Age', cell: (row) => `${ageInDays(row.capturedAt, now.toISOString())} days` },
                  { id: 'status', header: 'Status', cell: (row) => <ReviewStatusBadge status={row.reviewStatus} /> },
                  {
                    id: 'action',
                    header: 'Action',
                    align: 'end',
                    cell: (row) => {
                      const path = observationPath(row.id)
                      return path ? <Link className={styles.idLink} to={path} tabIndex={preview ? -1 : undefined} aria-label={`${preview ? 'View details for' : 'Review'} ${row.id}`}>
                        {preview ? 'View details' : 'Review'} →
                      </Link> : 'Unavailable'
                    },
                  },
                ]}
              />
            </Card>
          </div>
        )
      }}
    </QueryBoundary>
  )
}
