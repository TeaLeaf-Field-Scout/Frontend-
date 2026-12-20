import type { ReactNode } from 'react'
import { Badge, Card, DataTable, DemoDataBadge, DescriptionList, EmptyState, PageHeader } from '@/shared/components'
import { AssignmentActivity } from './AssignmentActivity'
import { assignmentStatuses, formatAssignmentDueDate, parseAssignmentTimestamp, type AssignmentStatus } from './assignmentListModel'
import {
  assignmentDetails, assignmentUnavailableMessage, notRecorded, recordedDateTime, recordedDivision, recordedWorker,
  type AssignmentReadFixture, type AssignmentReadRecord, type TaskRequirementSummary,
} from './assignmentReadModel'
import styles from './AssignmentRead.module.css'

const standardStages: readonly AssignmentStatus[] = ['draft', 'assigned', 'in_progress', 'submitted', 'completed']
const cancelledStages: readonly AssignmentStatus[] = ['draft', 'assigned', 'cancelled']
const priorityTones = { High: 'danger', Medium: 'warning', Low: 'neutral' } as const

function lifecycle(record: AssignmentReadRecord) {
  if (record.kind !== 'full' || record.status === 'reassigned') {
    return <p className={styles.note}>Lifecycle progress not recorded.</p>
  }
  const stages = record.status === 'cancelled' ? cancelledStages : standardStages
  return (
    <>
      <p className={styles.note}>Illustrative lifecycle stages. The highlighted stage shows the recorded status. Confirmed events appear in recorded activity.</p>
      <ol className={styles.stages} aria-label="Assignment lifecycle" role="list">
        {stages.map((stage) => (
          <li key={stage} aria-current={stage === record.status ? 'step' : undefined}>
            {assignmentStatuses[stage].label}
          </li>
        ))}
      </ol>
    </>
  )
}

function requirementLabel(level?: string | null): string {
  switch (level) {
    case 'required': return 'Required'
    case 'optional': return 'Optional'
    case 'not_required': return 'Not required'
    default: return notRecorded
  }
}

function TaskRequirements({ requirements }: { requirements?: TaskRequirementSummary | null }) {
  const fields = requirements?.inputs?.filter(({ label }) => label.trim())
  const photos = requirements?.photos
  const photoLevel = requirementLabel(photos?.level)
  const minimum = photos?.minimum
  const minimumLabel = typeof minimum === 'number' && Number.isInteger(minimum) && minimum > 0
    ? `at least ${minimum}` : 'minimum not recorded'
  return (
    <Card title="Task requirements">
      <DescriptionList items={[
        { label: 'Task inputs', value: fields?.length
          ? <ul className={styles.activity}>
            {fields.map(({ label, required }, index) => (
              <li key={index}>
                {label} · {required == null ? notRecorded : required ? 'Required' : 'Optional'}
              </li>
            ))}
          </ul>
          : requirements?.inputs?.length === 0 ? 'None' : notRecorded },
        { label: 'Photos', value: photos?.level === 'required' || photos?.level === 'optional'
          ? `${photoLevel} · ${minimumLabel}` : photoLevel },
        { label: 'Completion notes', value: requirementLabel(requirements?.completionNotes) },
      ]} />
    </Card>
  )
}

export function AssignmentDetails({ fixture, assignmentId, back, renderActions }: {
  fixture: AssignmentReadFixture
  assignmentId?: string
  back?: { to: string; label: string }
  renderActions?: (record: AssignmentReadRecord) => ReactNode
}) {
  const detail = assignmentId === undefined ? null : assignmentDetails(fixture, assignmentId)
  if (!detail) {
    return (
      <div className={styles.page}>
        <PageHeader title="Assignment Details" actions={<DemoDataBadge />} back={back} />
        <EmptyState title="Assignment unavailable" message={assignmentUnavailableMessage} />
      </div>
    )
  }

  const { record, group } = detail
  const status = assignmentStatuses[record.status]
  const estate = fixture.estates.find(({ id }) => id === record.estateId)?.name?.trim()
  const type = record.type === 'task' ? 'Task' : record.type === 'inspection' ? 'Inspection' : notRecorded
  const priority = record.priority
  const priorityTone = priority && Object.hasOwn(priorityTones, priority)
    ? priorityTones[priority as keyof typeof priorityTones] : null
  const inspectionRequirements = record.inspectionRequirements?.filter(({ section, fields }) => section.trim() && fields.trim())

  return (
    <div className={styles.page}>
      <PageHeader title={`${record.id} · ${record.title}`} subtitle={record.kind === 'summary' ? 'Summary record' : undefined}
        actions={<><DemoDataBadge />{renderActions?.(record)}</>} back={back} />
      <Card title="Assignment details">
        <DescriptionList columns={2} items={[
          { label: 'Assignment ID', value: record.id },
          { label: 'Type', value: type },
          { label: 'Estate', value: estate ? `${record.estateId} · ${estate}` : record.estateId },
          { label: 'Division', value: recordedDivision(fixture, record) },
          { label: 'Field worker', value: recordedWorker(record) },
          { label: 'Status', value: <Badge tone={status.tone}>{status.label}</Badge> },
          { label: 'Priority', value: priorityTone ? <Badge tone={priorityTone}>{priority}</Badge> : notRecorded },
          { label: 'Created', value: formatAssignmentDueDate(record.createdAt, notRecorded) },
          { label: 'Due date', value: formatAssignmentDueDate(record.dueDate, notRecorded) },
          { label: 'Worker acceptance', value: recordedDateTime(parseAssignmentTimestamp(record.acceptedAt)) },
          { label: 'Submission', value: recordedDateTime(parseAssignmentTimestamp(record.submittedAt)) },
          { label: 'Completion', value: recordedDateTime(parseAssignmentTimestamp(record.completedAt)) },
          { label: 'Instructions', value: record.instructions?.trim() || notRecorded },
        ]} />
      </Card>
      <Card title="Lifecycle stages">{lifecycle(record)}</Card>
      {record.type === 'task' && <TaskRequirements requirements={record.taskRequirements} />}
      {record.type === 'inspection' && (
        <Card title="Inspection requirements">
          {inspectionRequirements?.length ? <DataTable caption="Inspection observation form requirements"
            rows={inspectionRequirements} rowKey={(row) => JSON.stringify([row.section, row.fields])}
            columns={[
              { id: 'section', header: 'Section', cell: (row) => row.section },
              { id: 'fields', header: 'Captured', cell: (row) => row.fields },
            ]} />
            : <p className={styles.note}>{notRecorded}</p>}
        </Card>
      )}
      {group.length > 0 && (
        <Card title="Assigned together with">
          <ul className={styles.activity} aria-label="Related assignments">
            {group.map((member) => <li key={member.id}>{member.id} · {recordedWorker(member)}</li>)}
          </ul>
        </Card>
      )}
      <AssignmentActivity entries={record.activity} />
    </div>
  )
}
