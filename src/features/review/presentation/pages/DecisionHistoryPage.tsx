import type { ReactNode } from 'react'
import { Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { archivedObservationOrigin } from '../../dev/observationQueueNavigation'
import { dashboardPath, observationLinkPath } from '../../dev/reviewPreviewPaths'
import { scopedObservationDecisions, scopedObservationQueue } from '../../domain/rules'
import { OutcomeBadge, QueryBoundary } from '../components/badges'
import { compareOperationalDates, notRecorded, recordedOperationalDate, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

export function DecisionHistoryPage({ additionalSection }: { additionalSection?: ReactNode } = {}) {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader title="Decision History" back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle="Archived observations and selected decisions recorded in this fixture workspace." />
      {additionalSection}
      <QueryBoundary query={query} label="decision history">
        {(workspace) => {
          const { archived } = scopedObservationQueue(workspace)
          const archives = archived
            .map((observation, index) => {
              const id = typeof observation.id === 'string' ? observation.id : ''
              const path = id && id === id.trim() ? observationLinkPath(id) : undefined
              const date = observation.archivedAt ? recordedOperationalDate(observation.archivedAt) : undefined
              return { observation, index, id, path, date }
            })
            .sort((a, b) => compareOperationalDates(a.date, b.date) || a.id.localeCompare(b.id) || a.index - b.index)

          // Preserve the legacy recorded-day order and use the same ID tie-break for undated rows.
          const rows = scopedObservationDecisions(workspace)
            .map((row) => ({ ...row, date: validatedRecordedDate(row.decision.decidedAt) }))
            .sort((a, b) => (b.date?.day ?? '').localeCompare(a.date?.day ?? '') || b.decision.id.localeCompare(a.decision.id))
          return (
            <>
              <Card title="Archived Observations">
                <DataTable
                  caption="Archived observations"
                  rows={archives}
                  rowKey={({ index }) => String(index)}
                  empty={<EmptyState title="No archived observations available" />}
                  columns={[
                    {
                      id: 'observation', header: 'Observation', cell: ({ id, path }) => path
                        ? <IdLink to={path} state={archivedObservationOrigin}>{id}</IdLink>
                        : id.trim() ? `${id} · unavailable` : 'Observation ID unavailable',
                    },
                    { id: 'estate', header: 'Estate', cell: ({ observation }) => observation.estate.name || observation.estate.id },
                    { id: 'division', header: 'Division', cell: ({ observation }) => observation.division.name || observation.division.id },
                    { id: 'archived', header: 'Archived', cell: ({ date }) => date?.label ?? notRecorded },
                  ]}
                />
              </Card>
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
                        return path ? <IdLink to={path} state={archivedObservationOrigin}>{observation.id}</IdLink> : `${observation.id} · unavailable`
                      },
                    },
                    { id: 'division', header: 'Division', cell: ({ observation }) => observation.division.name || observation.division.id },
                    { id: 'decision', header: 'Recorded decision', cell: ({ decision }) => <OutcomeBadge outcome={decision.outcome} /> },
                    { id: 'date', header: 'Date', cell: ({ date }) => date?.label ?? notRecorded },
                  ]}
                />
              </Card>
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
