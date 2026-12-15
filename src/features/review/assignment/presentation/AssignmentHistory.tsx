import { Card, DataTable, DemoDataBadge, EmptyState, PageHeader } from '@/shared/components'
import { assignmentHistory, recordedDateTime, recordedDivision, recordedWorker, type AssignmentReadFixture } from './assignmentReadModel'
import styles from './AssignmentRead.module.css'

export function AssignmentHistory({ fixture }: { fixture: AssignmentReadFixture }) {
  return (
    <div className={styles.page}>
      <PageHeader title="Assignment History" actions={<DemoDataBadge />} />
      <Card>
        <DataTable
          caption="Completed assignments"
          rows={assignmentHistory(fixture)}
          rowKey={({ record }) => record.id}
          empty={<EmptyState title="No completed assignments" message="There are no completed assignments in this demo scope." icon="history" />}
          columns={[
            { id: 'assignment', header: 'Assignment ID', cell: ({ record }) => record.id },
            { id: 'division', header: 'Division', cell: ({ record }) => recordedDivision(fixture, record) },
            { id: 'worker', header: 'Field worker', cell: ({ record }) => recordedWorker(record) },
            { id: 'completed', header: 'Completed at', cell: ({ completedAt }) => recordedDateTime(completedAt) },
          ]}
        />
      </Card>
    </div>
  )
}
