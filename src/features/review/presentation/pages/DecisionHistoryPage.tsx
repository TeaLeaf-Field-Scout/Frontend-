import { Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { dashboardPath, observationLinkPath } from '../../dev/reviewPreviewPaths'
import { scopedObservationDecisions } from '../../domain/rules'
import { OutcomeBadge, QueryBoundary } from '../components/badges'
import { notRecorded, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

export function DecisionHistoryPage() {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader title="Decision History" back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle="Selected observation decisions recorded in this fixture workspace." />
      <QueryBoundary query={query} label="decision history">
        {(workspace) => {
          // Preserve the legacy recorded-day order and use the same ID tie-break for undated rows.
          const rows = scopedObservationDecisions(workspace)
            .map((row) => ({ ...row, date: validatedRecordedDate(row.decision.decidedAt) }))
            .sort((a, b) => (b.date?.day ?? '').localeCompare(a.date?.day ?? '') || b.decision.id.localeCompare(a.decision.id))
          return (
            <Card>
              <DataTable
                caption="Recorded observation decisions"
                rows={rows}
                rowKey={({ decision }) => decision.id}
                empty={<EmptyState title="No decision history available"
                  message="This preview has no recorded observation decisions to display for this workspace." icon="history" />}
                columns={[
                  {
                    id: 'observation', header: 'Observation', cell: ({ observation }) => {
                      const path = observationLinkPath(observation.id)
                      return path ? <IdLink to={path}>{observation.id}</IdLink> : `${observation.id} · unavailable`
                    },
                  },
                  { id: 'division', header: 'Division', cell: ({ observation }) => observation.division.name || observation.division.id },
                  { id: 'decision', header: 'Recorded decision', cell: ({ decision }) => <OutcomeBadge outcome={decision.outcome} /> },
                  { id: 'date', header: 'Date', cell: ({ date }) => date?.label ?? notRecorded },
                ]}
              />
            </Card>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
