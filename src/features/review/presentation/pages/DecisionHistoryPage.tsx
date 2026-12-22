import { useEffect, useRef, type ReactNode } from 'react'
import { Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { archivedObservationOrigin } from '../../dev/observationQueueNavigation'
import { dashboardPath, observationLinkPath } from '../../dev/reviewPreviewPaths'
import { scopedObservationDecisions, scopedObservationQueue } from '../../domain/rules'
import { OutcomeBadge, QueryBoundary } from '../components/badges'
import { compareOperationalDates, notRecorded, recordedOperationalDate, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

export function DecisionHistoryPage({ additionalSection, assignmentHistorySelected = false }: {
  additionalSection?: ReactNode
  assignmentHistorySelected?: boolean
} = {}) {
  const query = useReviewWorkspace()
  const assignmentSection = useRef<HTMLElement>(null)
  const observationSection = useRef<HTMLElement>(null)
  const wasSelected = useRef(false)

  useEffect(() => {
    const section = assignmentSection.current
    if (assignmentHistorySelected && section) {
      if (!wasSelected.current) section.focus({ preventScroll: true })
      // The independent observation read can change the section's position.
      // Keep the selected section in view while it still owns focus.
      if (document.activeElement === section) section.scrollIntoView?.({ block: 'start' })
    } else if (wasSelected.current) {
      observationSection.current?.focus()
    }
    wasSelected.current = assignmentHistorySelected
  }, [assignmentHistorySelected, query.isPending])

  return (
    <div className={styles.page}>
      <PageHeader title="Decision History" back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle={additionalSection ? 'Archived observations, recorded decisions and completed assignments.' : 'Archived observations and selected decisions recorded in this fixture workspace.'} />
      <section ref={observationSection} className={styles.historySection} aria-labelledby="observation-history-heading" tabIndex={-1}>
        <h2 id="observation-history-heading" className={styles.historySectionTitle}>Observation History</h2>
        <QueryBoundary query={query} label="decision history">
          {(workspace) => {
            const { archived } = scopedObservationQueue(workspace)
            const archives = archived
              .map((observation, index) => {
                const id = typeof observation.id === 'string' ? observation.id : ''
                const path = id && id === id.trim() ? observationLinkPath(id) : undefined
                const date = observation.archivedAt ? recordedOperationalDate(observation.archivedAt) : undefined
                return { kind: 'archive' as const, observation, index, id, path, date }
              })
              .sort((a, b) => compareOperationalDates(a.date, b.date) || a.id.localeCompare(b.id) || a.index - b.index)

            // Preserve the legacy recorded-day order and use the same ID tie-break for undated rows.
            const decisions = scopedObservationDecisions(workspace)
              .map((row) => ({
                ...row,
                kind: 'decision' as const,
                id: row.observation.id,
                path: observationLinkPath(row.observation.id),
                date: validatedRecordedDate(row.decision.decidedAt),
              }))
              .sort((a, b) => (b.date?.day ?? '').localeCompare(a.date?.day ?? '') || b.decision.id.localeCompare(a.decision.id))
            // An archive marker and each recorded decision are distinct history entries.
            // Keep both existing orders and all decision identities, even for the same observation.
            const rows = [...archives, ...decisions]
            return (
              <Card className={rows.length ? styles.observationHistoryTable : undefined}>
                <DataTable
                  caption="Observation History"
                  rows={rows}
                  rowKey={(row) => row.kind === 'archive' ? `archive:${row.index}` : `decision:${row.decision.id}`}
                  empty={<EmptyState title="No observation history available"
                    message="This workspace has no archived observations or recorded observation decisions." icon="history" />}
                  columns={[
                    {
                      id: 'observation', header: 'Observation', width: '18%', cell: ({ id, path }) => path
                        ? <IdLink to={path} state={archivedObservationOrigin}>{id}</IdLink>
                        : id.trim() ? `${id} · unavailable` : 'Observation ID unavailable',
                    },
                    {
                      id: 'division', header: 'Division / estate', width: '28%', cell: (row) => (
                        <>
                          {row.observation.division.name || row.observation.division.id}
                          {row.kind === 'archive' && (
                            <div className={styles.muted}>{row.observation.estate.name || row.observation.estate.id}</div>
                          )}
                        </>
                      ),
                    },
                    {
                      id: 'event', header: 'Recorded event', width: '28%', cell: (row) => row.kind === 'archive'
                        ? 'Archived observation' : <OutcomeBadge outcome={row.decision.outcome} />,
                    },
                    { id: 'date', header: 'Date', width: '26%', cell: ({ date }) => <span className={styles.historyDate}>{date?.label ?? notRecorded}</span> },
                  ]}
                />
                {rows.length > 0 && !archives.length && <p className={styles.muted}>No archived observations available</p>}
                {rows.length > 0 && !decisions.length && <p className={styles.muted}>No decision history available</p>}
              </Card>
            )
          }}
        </QueryBoundary>
      </section>
      {additionalSection && (
        <section ref={assignmentSection} className={styles.historySection} aria-label="Assignment History" tabIndex={-1}>
          {additionalSection}
        </section>
      )}
    </div>
  )
}
