import { Button, ButtonLink, Card, DataTable, EmptyState, KpiCard, PageHeader, type KpiTone } from '@/shared/components'
import { divisionQuarantinePath, resolvePreviewQuarantineRecord, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { QUARANTINE_STATE_LABEL, type QuarantineState } from '../../domain/models'
import { scopedIngestionQuarantine } from '../../domain/rules'
import { QuarantineBadge, QueryBoundary } from '../components/badges'
import { formatQuarantineDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

const summaries: ReadonlyArray<{ state: QuarantineState; tone: KpiTone }> = [
  { state: 'pending_decision', tone: 'warning' },
  { state: 'released_pending_ingest', tone: 'info' },
  { state: 'ingest_retry_required', tone: 'purple' },
  { state: 'rejected', tone: 'success' },
]

export function QuarantineQueuePage() {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader title="Ingestion Quarantine Queue" subtitle="Recorded intake and decision states for quarantined offline items."
        actions={<><ButtonLink variant="secondary" to={divisionQuarantinePath}>Operational quarantine</ButtonLink>
          <Button variant="secondary" icon="refresh" onClick={() => void query.refetch()} loading={query.isFetching}>Refresh</Button></>} />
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
                <DataTable
                  caption="Quarantined offline items"
                  rows={records.map((record, index) => ({ record, index }))}
                  rowKey={({ index }) => String(index)}
                  empty={<EmptyState title="No quarantined items in your scope" icon="archive" />}
                  columns={[
                    {
                      id: 'record', header: 'Record', width: '18%',
                      cell: ({ record: { id } }) => resolvePreviewQuarantineRecord(records, id)
                        ? <IdLink to={reviewPreviewPaths.quarantineRecord(id)}>{id}</IdLink>
                        : typeof id === 'string' && id.trim() ? id : 'Not recorded',
                    },
                    { id: 'division', header: 'Division', width: '27%', cell: ({ record }) => record.division.name || record.division.id },
                    { id: 'quarantined', header: 'Quarantined', width: '24%', cell: ({ record }) => formatQuarantineDate(record.quarantinedAt) },
                    { id: 'state', header: 'State', cell: ({ record }) => <QuarantineBadge state={record.state} /> },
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
