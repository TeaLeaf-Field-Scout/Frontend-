import { useParams } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import { quarantinePath, resolvePreviewQuarantineRecord } from '../../dev/reviewPreviewPaths'
import { scopedIngestionQuarantine } from '../../domain/rules'
import { QuarantineBadge, QueryBoundary } from '../components/badges'
import { formatQuarantineDate } from '../components/format'
import { Fields } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

const notRecorded = 'Not recorded'

export function QuarantineRecordPage() {
  const { quarantineId } = useParams()
  const query = useReviewWorkspace()
  const back = { to: quarantinePath, label: 'Back to quarantine queue' }

  return (
    <div className={styles.page}>
      <QueryBoundary query={query} label="quarantine record">
        {(workspace) => {
          const record = resolvePreviewQuarantineRecord(scopedIngestionQuarantine(workspace), quarantineId)
          if (!record) {
            return (
              <Card>
                <EmptyState title="Quarantine record unavailable" message="This record could not be uniquely resolved in the preview workspace."
                  action={<ButtonLink variant="secondary" to={back.to}>{back.label}</ButtonLink>} />
              </Card>
            )
          }
          const { decision } = record
          return (
            <>
              <PageHeader title={`Quarantine Record ${record.id}`} back={back}
                actions={<QuarantineBadge state={record.state} />} />
              <div className={styles.split}>
                <Card title="Intake record">
                  <Fields items={[
                    { label: 'Device observation', value: record.deviceObservationId || notRecorded },
                    { label: 'Estate', value: record.estate.name || record.estate.id },
                    { label: 'Division', value: record.division.name || record.division.id },
                    { label: 'Captured', value: formatQuarantineDate(record.capturedAt) },
                    { label: 'Quarantined', value: formatQuarantineDate(record.quarantinedAt) },
                    { label: 'Quarantine reason', value: record.reason || notRecorded },
                    { label: 'Ingest receipt', value: record.ingestReceipt || notRecorded },
                  ]} />
                </Card>
                <Card title="Recorded decision">
                  {decision ? (
                    <Fields items={[
                      { label: 'Decision ID', value: decision.id || notRecorded },
                      { label: 'Outcome', value: decision.outcome === 'release' ? 'Release' : 'Unknown outcome' },
                      { label: 'Decided by', value: decision.by.fullName || notRecorded },
                      { label: 'Decided', value: formatQuarantineDate(decision.at) },
                      { label: 'Decision reason', value: decision.reason || notRecorded },
                    ]} />
                  ) : <p className={styles.note}>{notRecorded}</p>}
                </Card>
              </div>
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
