import { Badge, Button, Card, DataTable, EmptyState, KpiCard, PageHeader, type KpiTone } from '@/shared/components'
import { QUARANTINE_STATE_LABEL, type QuarantineItem, type QuarantineState } from '../../domain/models'
import { scopedIngestionQuarantine } from '../../domain/rules'
import { QuarantineBadge, QueryBoundary } from '../components/badges'
import { formatDateTime } from '../components/format'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

const summaries: ReadonlyArray<{ state: QuarantineState; tone: KpiTone }> = [
  { state: 'pending_decision', tone: 'warning' },
  { state: 'released_pending_ingest', tone: 'info' },
  { state: 'ingest_retry_required', tone: 'purple' },
  { state: 'rejected', tone: 'success' },
]

const notRecorded = 'Not recorded'

function recordedDate(value: string) {
  const instant = value.includes('T') ? value : `${value}T12:00:00+05:30`
  return Number.isFinite(Date.parse(instant)) ? formatDateTime(value) : notRecorded
}

export function QuarantineQueuePage() {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader title="Ingestion Quarantine Queue" subtitle="Recorded intake and decision states for quarantined offline items."
        actions={<Button variant="secondary" icon="refresh" onClick={() => void query.refetch()} loading={query.isFetching}>Refresh</Button>} />
      <QueryBoundary query={query} label="ingestion quarantine queue">
        {(workspace) => {
          const records = scopedIngestionQuarantine(workspace)
          return (
            <>
              <div className={styles.kpiRow4}>
                {summaries.map(({ state, tone }) => (
                  <KpiCard key={state} label={QUARANTINE_STATE_LABEL[state]} value={records.filter((item) => item.state === state).length}
                    icon="archive" tone={tone} />
                ))}
              </div>
              <Card>
                <DataTable<QuarantineItem>
                  caption="Quarantined offline items"
                  rows={records}
                  rowKey={(row) => row.id}
                  empty={<EmptyState title="No quarantined items in your scope" icon="archive" />}
                  columns={[
                    { id: 'record', header: 'Record', cell: (row) => row.id },
                    { id: 'device', header: 'Device observation', cell: (row) => row.deviceObservationId || notRecorded },
                    { id: 'estate', header: 'Estate', cell: (row) => row.estate.name || row.estate.id },
                    { id: 'division', header: 'Division', cell: (row) => row.division.name || row.division.id },
                    { id: 'captured', header: 'Captured', cell: (row) => recordedDate(row.capturedAt) },
                    { id: 'quarantined', header: 'Quarantined', cell: (row) => recordedDate(row.quarantinedAt) },
                    { id: 'reason', header: 'Quarantine reason', cell: (row) => row.reason || notRecorded },
                    {
                      id: 'state', header: 'State', cell: (row) => Object.hasOwn(QUARANTINE_STATE_LABEL, row.state)
                        ? <QuarantineBadge state={row.state} />
                        : <Badge tone="neutral">Unknown state</Badge>,
                    },
                    { id: 'receipt', header: 'Ingest receipt', cell: (row) => row.ingestReceipt || notRecorded },
                    {
                      id: 'decision', header: 'Recorded decision', cell: ({ decision }) => decision ? (
                        <div>
                          <strong>{decision.outcome === 'release' ? 'Release' : 'Unknown outcome'}</strong> · {decision.id || notRecorded}
                          <div>{decision.by.fullName || notRecorded} · {recordedDate(decision.at)}</div>
                          <div>{decision.reason || notRecorded}</div>
                        </div>
                      ) : notRecorded,
                    },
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
