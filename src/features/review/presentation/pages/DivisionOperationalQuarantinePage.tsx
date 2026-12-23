import { Button, ButtonLink, Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { dashboardPath, quarantinePath } from '../../dev/reviewPreviewPaths'
import { quarantineDetailPath } from '../../dev/quarantinePreviewPaths'
import { scopedDivisionOperations } from '../../domain/rules'
import { DivisionOperationalStatusBadge, DivisionQuarantineStatusBadge, QueryBoundary } from '../components/badges'
import { compareOperationalDates, notRecorded, recordedLocationLabel, recordedOperationalDate, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

export function DivisionOperationalQuarantinePage() {
  const query = useReviewWorkspace()

  return (
    <div className={`${styles.page} ${styles.operationalQuarantine}`}>
      <PageHeader title="Division Operational Quarantine" back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle="Review current division operating status and recorded quarantine periods in this fixture workspace."
        actions={<><ButtonLink variant="secondary" to={quarantinePath}>Ingestion quarantine</ButtonLink>
          <Button variant="secondary" icon="refresh" onClick={() => void query.refetch({ cancelRefetch: false })}
          disabled={query.isFetching} loading={query.isFetching} loadingLabel="Refreshing…">Refresh</Button></>} />
      <QueryBoundary query={query} label="division operational quarantine">
        {(workspace) => {
          const { divisions, records } = scopedDivisionOperations(workspace)
          const quarantineRows = records.map((record) => ({ record, initiated: recordedOperationalDate(record.initiatedAt) }))
            .sort((a, b) => compareOperationalDates(a.initiated, b.initiated) || b.record.id.localeCompare(a.record.id))
          return (
            <>
              <Card title="Division operational status">
                <p className={styles.quarantineTableNote}>Current recorded operating status for each estate and division.</p>
                <DataTable
                  caption="Division operational status"
                  rows={divisions}
                  rowKey={({ estateId, id }) => JSON.stringify([estateId, id])}
                  empty={<EmptyState title="No division status available" icon="archive" />}
                  columns={[
                    { id: 'division', header: 'Division', cell: recordedLocationLabel },
                    { id: 'estate', header: 'Estate', cell: ({ estateId }) => workspace.estates.find(({ id }) => id === estateId)?.name || estateId },
                    { id: 'status', header: 'Operational status', cell: (division) => <DivisionOperationalStatusBadge status={division.operationalStatus} /> },
                  ]}
                />
              </Card>
              <Card title="Recorded division quarantines">
                <p className={styles.quarantineTableNote}>Active and Released describe the quarantine record. The division's current operating status is shown in the table above.</p>
                <DataTable
                  caption="Recorded division quarantines"
                  rows={quarantineRows}
                  rowKey={({ record }) => record.id}
                  empty={<EmptyState title="No division quarantine records available" icon="archive" />}
                  columns={[
                    { id: 'record', header: 'Quarantine ID', cell: ({ record }) => {
                      const path = quarantineDetailPath(record.id)
                      return path ? <IdLink to={path}>{record.id}</IdLink> : record.id
                    } },
                    { id: 'division', header: 'Division', cell: ({ record }) => recordedLocationLabel(record.division) },
                    { id: 'estate', header: 'Estate', cell: ({ record }) => recordedLocationLabel(record.estate) },
                    { id: 'state', header: 'Quarantine status', cell: ({ record }) => <DivisionQuarantineStatusBadge status={record.status} /> },
                    { id: 'initiated', header: 'Initiated', cell: ({ initiated }) => initiated?.label ?? notRecorded },
                    { id: 'released', header: 'Released at', cell: ({ record }) =>
                      record.status === 'Released' ? validatedRecordedDate(record.release?.at)?.label ?? notRecorded : notRecorded },
                  ]}
                />
                <p className={styles.note}>This overview is read-only. Select a recorded quarantine to view details and related Quarantine Assignments. Operational assignment submission and release actions are unavailable in this preview.</p>
              </Card>
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
