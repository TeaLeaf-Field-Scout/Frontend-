import type { ReactNode } from 'react'
import { Badge, Card, DataTable, DemoDataBadge, EmptyState, PageHeader, type BadgeTone } from '@/shared/components'
import { assignmentDisplayId } from './assignmentListModel'
import {
  assignmentHistory,
  assignmentHistoryActivityLabel,
  recordedDateTime,
  recordedDivision,
  recordedWorker,
  type AssignmentHistoryRow,
  type AssignmentReadFixture,
} from './assignmentReadModel'
import styles from './AssignmentRead.module.css'

const ACTIVITY_TONE: Record<AssignmentHistoryRow['activity'], BadgeTone> = {
  created: 'neutral',
  updated: 'info',
  assigned: 'info',
  cancelled: 'danger',
  completed: 'success',
}

export function AssignmentHistory({ fixture, embedded = false, renderAssignment }: {
  fixture: AssignmentReadFixture
  embedded?: boolean
  renderAssignment?: (id: string) => ReactNode
}) {
  const tableCard = (
    <Card title={embedded ? 'Assignment History' : undefined} action={embedded ? <DemoDataBadge /> : undefined}>
      <DataTable
        caption="Assignment history"
        rows={assignmentHistory(fixture)}
        rowKey={(row) => row.rowKey}
        empty={<EmptyState title="No assignment history" message="There are no recorded assignment history entries in this demo scope." icon="history" />}
        columns={[
          { id: 'assignment', header: 'Assignment ID', cell: ({ record }) => renderAssignment?.(record.id) ?? assignmentDisplayId(record.id) },
          { id: 'division', header: 'Division', cell: ({ record }) => recordedDivision(fixture, record) },
          { id: 'worker', header: 'Field worker', cell: ({ record }) => recordedWorker(record) },
          {
            id: 'activity',
            header: 'Activity',
            cell: ({ activity }) => <Badge tone={ACTIVITY_TONE[activity]}>{assignmentHistoryActivityLabel(activity)}</Badge>,
          },
          { id: 'date', header: 'Recorded at', cell: ({ timestamp }) => recordedDateTime(timestamp) },
        ]}
      />
    </Card>
  )

  if (embedded) return tableCard

  return (
    <div className={styles.page}>
      <PageHeader title="Assignment History" actions={<DemoDataBadge />} />
      {tableCard}
    </div>
  )
}
