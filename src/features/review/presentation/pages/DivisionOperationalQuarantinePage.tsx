import { Badge, Banner, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader } from '@/shared/components'
import { dashboardPath, divisionQuarantineLinkPath, quarantinePath, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { OPERATIONAL_STATUS_LABEL, type DivisionOperationalStatus, type DivisionQuarantine } from '../../domain/models'
import { scopedDivisionOperations } from '../../domain/rules'
import { QueryBoundary } from '../components/badges'
import { compareOperationalDates, notRecorded, recordedOperationalDate, validatedRecordedDate } from '../components/format'
import { IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

function recordedLocationLabel({ id, name }: DivisionQuarantine['division']) {
  return typeof name === 'string' && name.trim() ? `${name} (${id})` : id
}

function operationalStatus(status: DivisionOperationalStatus) {
  return Object.hasOwn(OPERATIONAL_STATUS_LABEL, status)
    ? <Badge tone={status === 'restricted' ? 'danger' : 'success'}>{OPERATIONAL_STATUS_LABEL[status]}</Badge>
    : notRecorded
}

function quarantineStatus(status: DivisionQuarantine['status']) {
  if (status === 'Active') return <Badge tone="warning">Active</Badge>
  if (status === 'Released') return <Badge tone="neutral">Released</Badge>
  return notRecorded
}

export function DivisionOperationalQuarantinePage() {
  const query = useReviewWorkspace()

  return (
    <div className={styles.page}>
      <PageHeader title="Division Operational Quarantine" back={{ to: dashboardPath, label: 'Back to Dashboard' }}
        subtitle="Recorded division status and quarantine records available in this fixture workspace."
        actions={<>
          <Button variant="secondary" icon="refresh" onClick={() => void query.refetch({ cancelRefetch: false })}
            disabled={query.isFetching} loading={query.isFetching} loadingLabel="Refreshing…">Refresh</Button>
          <ButtonLink variant="secondary" to={quarantinePath}>Ingestion quarantine</ButtonLink>
          <ButtonLink icon="plus" to={reviewPreviewPaths.divisionQuarantineNew()}>Quarantine a Division</ButtonLink>
        </>} />
      <Banner tone="info" title="Preview boundary">Operational assignment submission and release actions are unavailable in this preview.</Banner>
      <QueryBoundary query={query} label="division operational quarantine">
        {(workspace) => {
          const { divisions, records } = scopedDivisionOperations(workspace)
          const activeByPair = new Map(
            records
              .filter((record) => record.status === 'Active')
              .map((record) => [`${record.estate.id}::${record.division.id}`, record]),
          )
          const quarantineRows = records.map((record) => ({ record, initiated: recordedOperationalDate(record.initiatedAt) }))
            .sort((a, b) => compareOperationalDates(a.initiated, b.initiated) || b.record.id.localeCompare(a.record.id))
          return (
            <>
              <Card title="Division operational status">
                <DataTable
                  caption="Division operational status"
                  rows={divisions}
                  rowKey={({ estateId, id }) => JSON.stringify([estateId, id])}
                  empty={<EmptyState title="No division status available" icon="archive" />}
                  columns={[
                    {
                      id: 'division',
                      header: 'Division',
                      cell: (division) => {
                        const active = activeByPair.get(`${division.estateId}::${division.id}`)
                        const activePath = active ? divisionQuarantineLinkPath(active.id) : undefined
                        const target = activePath ?? reviewPreviewPaths.divisionQuarantineNew({ estate: division.estateId, division: division.id })
                        return <IdLink to={target}>{recordedLocationLabel(division)}</IdLink>
                      },
                    },
                    { id: 'estate', header: 'Estate', cell: ({ estateId }) => workspace.estates.find(({ id }) => id === estateId)?.name || estateId },
                    { id: 'status', header: 'Operational status', cell: (division) => operationalStatus(division.operationalStatus) },
                  ]}
                />
              </Card>
              <Card title="Recorded division quarantines">
                <DataTable
                  caption="Recorded division quarantines"
                  rows={quarantineRows}
                  rowKey={({ record }) => record.id}
                  empty={<EmptyState title="No division quarantine records available" icon="archive" />}
                  columns={[
                    {
                      id: 'record',
                      header: 'Quarantine ID',
                      cell: ({ record }) => {
                        const path = divisionQuarantineLinkPath(record.id)
                        return path ? <IdLink to={path}>{record.id}</IdLink> : record.id
                      },
                    },
                    { id: 'division', header: 'Division', cell: ({ record }) => recordedLocationLabel(record.division) },
                    { id: 'estate', header: 'Estate', cell: ({ record }) => recordedLocationLabel(record.estate) },
                    { id: 'state', header: 'Quarantine status', cell: ({ record }) => quarantineStatus(record.status) },
                    { id: 'initiated', header: 'Initiated', cell: ({ initiated }) => initiated?.label ?? notRecorded },
                    { id: 'released', header: 'Released at', cell: ({ record }) =>
                      record.status === 'Released' ? validatedRecordedDate(record.release?.at)?.label ?? notRecorded : notRecorded },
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
