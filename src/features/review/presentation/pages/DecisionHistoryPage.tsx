import type { ReactNode } from 'react'
import { Badge, Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { archivedObservationOrigin } from '../../dev/observationQueueNavigation'
import { dashboardPath, observationLinkPath } from '../../dev/reviewPreviewPaths'
import type { DecisionOutcome, ReviewObservation } from '../../domain/models'
import { scopedObservationDecisions, scopedObservationQueue } from '../../domain/rules'
import { OutcomeBadge, QueryBoundary } from '../components/badges'
import { compareOperationalDates, notRecorded, recordedOperationalDate, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

type ObservationHistoryRow =
  | {
      rowKey: string
      kind: 'decision'
      decisionId: string
      outcome: DecisionOutcome
      observation: ReviewObservation
      id: string
      path: string | undefined
      date: ReturnType<typeof validatedRecordedDate>
      opDate: ReturnType<typeof recordedOperationalDate>
      archived: boolean
    }
  | {
      rowKey: string
      kind: 'archive'
      index: number
      observation: ReviewObservation
      id: string
      path: string | undefined
      date: ReturnType<typeof validatedRecordedDate>
      opDate: ReturnType<typeof recordedOperationalDate>
    }

function compareHistoryRows(a: ObservationHistoryRow, b: ObservationHistoryRow): number {
  const dayCmp = (b.date?.day ?? '').localeCompare(a.date?.day ?? '')
  if (dayCmp !== 0) return dayCmp
  if (a.kind === 'decision' && b.kind === 'decision') {
    return b.decisionId.localeCompare(a.decisionId)
  }
  if (a.kind === 'archive' && b.kind === 'archive') {
    return compareOperationalDates(a.opDate, b.opDate) || a.id.localeCompare(b.id) || a.index - b.index
  }
  const opCmp = compareOperationalDates(a.opDate, b.opDate)
  if (opCmp !== 0) return opCmp
  return a.kind === 'archive' ? -1 : 1
}

export function DecisionHistoryPage({ assignmentHistorySection }: { assignmentHistorySection?: ReactNode } = {}) {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader
        title="Decision History"
        back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle="Observation and assignment history recorded in this fixture workspace."
      />
      <QueryBoundary query={query} label="decision history">
        {(workspace) => {
          const { archived } = scopedObservationQueue(workspace)
          const decisions = scopedObservationDecisions(workspace)
          const hasEndProcessDecision = new Set(
            decisions
              .filter(({ decision }) => decision.outcome === 'process_ended')
              .map(({ observation }) => observation.id),
          )

          const decisionRows: ObservationHistoryRow[] = decisions.map(({ decision, observation }) => {
            const id = observation.id
            const path = observationLinkPath(id)
            const date = validatedRecordedDate(decision.decidedAt)
            const opDate = typeof decision.decidedAt === 'string' ? recordedOperationalDate(decision.decidedAt) : undefined
            return {
              rowKey: `decision:${decision.id}`,
              kind: 'decision',
              decisionId: decision.id,
              outcome: decision.outcome,
              observation,
              id,
              path,
              date,
              opDate,
              archived: Boolean(observation.archivedAt),
            }
          })

          const archiveRows: ObservationHistoryRow[] = archived
            .map((observation, index) => ({ observation, index }))
            .filter(({ observation }) => !hasEndProcessDecision.has(observation.id))
            .map(({ observation, index }) => {
              const id = typeof observation.id === 'string' ? observation.id : ''
              const path = id && id === id.trim() ? observationLinkPath(id) : undefined
              const date = observation.archivedAt ? validatedRecordedDate(observation.archivedAt) : undefined
              const opDate = observation.archivedAt ? recordedOperationalDate(observation.archivedAt) : undefined
              return {
                rowKey: `archive:${index}:${id}`,
                kind: 'archive',
                index,
                observation,
                id,
                path,
                date,
                opDate,
              }
            })

          const observationHistoryRows = [...decisionRows, ...archiveRows].sort(compareHistoryRows)

          return (
            <>
              <Card title="Observation History">
                <DataTable
                  caption="Observation history"
                  rows={observationHistoryRows}
                  rowKey={(row) => row.rowKey}
                  empty={
                    <EmptyState
                      title="No observation history available"
                      message="This workspace has no recorded observation decisions or archived observations to display."
                      icon="history"
                    />
                  }
                  columns={[
                    {
                      id: 'observation',
                      header: 'Observation',
                      cell: (row) => {
                        if (!row.path) {
                          return row.id.trim() ? `${row.id} · unavailable` : 'Observation ID unavailable'
                        }
                        const fromArchive = row.kind === 'archive' || row.archived
                        return (
                          <IdLink to={row.path} state={fromArchive ? archivedObservationOrigin : undefined}>
                            {row.id}
                          </IdLink>
                        )
                      },
                    },
                    {
                      id: 'division',
                      header: 'Division',
                      cell: ({ observation }) => observation.division.name || observation.division.id,
                    },
                    {
                      id: 'decision',
                      header: 'Decision',
                      cell: (row) =>
                        row.kind === 'decision' ? (
                          <span className={styles.chipsInline}>
                            <OutcomeBadge outcome={row.outcome} />
                            {row.archived && row.outcome !== 'process_ended' && <Badge tone="neutral">Archived</Badge>}
                          </span>
                        ) : (
                          <Badge tone="neutral">Archived</Badge>
                        ),
                    },
                    {
                      id: 'date',
                      header: 'Date',
                      cell: ({ date }) => date?.label ?? notRecorded,
                    },
                  ]}
                />
              </Card>
              {assignmentHistorySection}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
