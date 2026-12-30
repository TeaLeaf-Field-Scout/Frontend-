import { useContext, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import { ButtonLink, DemoDataBadge, EmptyState, PageHeader } from '@/shared/components'
import type { CreatedQuarantineAssignment } from '../../domain/models'
import { canModifyPreWorkAssignment } from '../../domain/rules'
import { QueryBoundary } from '../../presentation/components/badges'
import { errorText } from '../../presentation/components/format'
import { useSafeToast } from '../../presentation/components/useSafeToast'
import { QuarantineAssignmentEditForm } from '../../presentation/pages/DivisionQuarantineWorkflowPages'
import { useQuarantineAssignmentOptions, useReviewActions } from '../../presentation/services/queries'
import { ReviewContext } from '../../presentation/services/reviewServices'
import { assignmentEditFields } from '../presentation/assignmentDraftEditModel'
import { AssignmentDraftForm } from '../presentation/AssignmentDraftForm'
import type { AssignmentDraftFields } from '../presentation/assignmentDraftFormModel'
import {
  assignmentUnavailableMessage,
  scopedAssignmentIdentityIndex,
  type AssignmentReadFixture,
  type AssignmentReadRecord,
} from '../presentation/assignmentReadModel'
import { assignmentDraftEditOptions } from './assignmentDraftPreviewOptions'
import { assignmentDetailsSearch, assignmentDraftEditTitle, assignmentReturnLink } from './assignmentPreviewContext'
import { useLiveAssignmentFixture } from './useLiveAssignmentFixture'
import { assignmentDetailPath, readAssignmentDraftEditIdentity } from './assignmentPreviewPaths'
import { assignmentWorkspace } from './assignmentPreviewWorkspace'

function QuarantineEditBoundary({
  assignment,
  returnPath,
}: {
  assignment: CreatedQuarantineAssignment
  returnPath: string
}) {
  const query = useQuarantineAssignmentOptions(assignment.quarantineId)
  return (
    <QueryBoundary query={query} label="quarantine assignment edit form">
      {(data) => {
        if (data.quarantine.status !== 'Active') {
          return (
            <>
              <PageHeader
                title={assignmentDraftEditTitle}
                back={{ to: returnPath, label: 'Back to Assignment Details' }}
                actions={<DemoDataBadge />}
              />
              <EmptyState
                title="Quarantine is no longer active"
                message={`${data.quarantine.id} has been released, so ${assignment.id} can no longer be edited.`}
                action={<ButtonLink variant="secondary" to={returnPath}>Back to Assignment Details</ButtonLink>}
              />
            </>
          )
        }
        return (
          <QuarantineAssignmentEditForm
            key={`${assignment.id}-${assignment.version}`}
            data={data}
            assignment={assignment}
            returnPath={returnPath}
          />
        )
      }}
    </QueryBoundary>
  )
}

function StatefulNormalEditForm({
  record,
  initialFields,
  options,
  returnPath,
}: {
  record: AssignmentReadRecord
  initialFields: AssignmentDraftFields
  options: ReturnType<typeof assignmentDraftEditOptions>
  returnPath: string
}) {
  const navigate = useNavigate()
  const toast = useSafeToast()
  const actions = useReviewActions()
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [failure, setFailure] = useState<string | null>(null)

  async function handleSave(fields: AssignmentDraftFields, targetStatus: 'draft' | 'assigned', reason: string) {
    setFailure(null)
    try {
      await actions.updateFieldworkAssignment.mutateAsync({
        id: record.id,
        input: {
          estateId: fields.estateId,
          divisionId: fields.divisionId,
          fieldWorkerId: fields.workerId.trim() || null,
          title: fields.title,
          instructions: fields.instructions,
          priority: fields.priority as 'Low' | 'Medium' | 'High',
          dueDate: fields.dueDate,
          status: targetStatus,
          taskCategoryId: fields.type === 'task' ? (fields.category || 'custom') : null,
          taskInputs: fields.type === 'task' ? fields.inputs.map((item) => item.label) : undefined,
          reason,
        },
        meta: { expectedVersion: record.version ?? 1, idempotencyKey },
      })
      toast.show({
        tone: 'success',
        title: targetStatus === 'assigned' && record.status === 'draft' ? 'Assignment assigned' : 'Assignment updated',
        message: `${record.id} changes were saved and recorded in Assignment History.`,
      })
      navigate(returnPath)
    } catch (error) {
      setFailure(errorText(error))
    }
  }

  return (
    <AssignmentDraftForm
      key={`${record.id}-${record.version ?? 1}`}
      mode="edit"
      assignmentId={record.id}
      initialStatus={record.status === 'assigned' ? 'assigned' : 'draft'}
      initialFields={initialFields}
      options={options}
      returnPath={returnPath}
      pending={actions.updateFieldworkAssignment.isPending}
      submitError={failure}
      onSave={handleSave}
    />
  )
}

export function AssignmentDraftEditPreviewPage({ fixture: baseFixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture } = {}) {
  const review = useContext(ReviewContext)
  const { fixture, quarantineById } = useLiveAssignmentFixture(baseFixture)
  const { pathname, search } = useLocation()
  const id = readAssignmentDraftEditIdentity(pathname)
  const detailsPath = id === undefined ? undefined : assignmentDetailPath(id)
  const record = id === undefined ? null : scopedAssignmentIdentityIndex(fixture).get(id)

  if (!detailsPath || !record || !canModifyPreWorkAssignment(record)) {
    return (
      <>
        <PageHeader title={assignmentDraftEditTitle} back={assignmentReturnLink(search)} actions={<DemoDataBadge />} />
        <EmptyState title="Assignment unavailable" message={assignmentUnavailableMessage} />
      </>
    )
  }

  const back = {
    label: 'Back to Assignment Details',
    to: detailsPath + assignmentDetailsSearch(search),
  }

  const quarantineAssignment = quarantineById.get(record.id)
  if (quarantineAssignment && review?.port) {
    return <QuarantineEditBoundary assignment={quarantineAssignment} returnPath={back.to} />
  }

  const options = assignmentDraftEditOptions(fixture.scope)
  const initialFields = assignmentEditFields(record, options)
  const canPersist = Boolean(review?.port?.updateFieldworkAssignment)

  return (
    <>
      <PageHeader
        title={assignmentDraftEditTitle}
        back={back}
        actions={<DemoDataBadge />}
        subtitle={
          initialFields
            ? `${record.id} · ${record.status === 'assigned' ? 'Assigned (not yet started)' : 'Draft'}`
            : undefined
        }
      />
      {initialFields ? (
        canPersist ? (
          <StatefulNormalEditForm
            record={record}
            initialFields={initialFields}
            options={options}
            returnPath={back.to}
          />
        ) : (
          <AssignmentDraftForm
            key={record.id}
            mode="edit"
            assignmentId={record.id}
            initialStatus={record.status === 'assigned' ? 'assigned' : 'draft'}
            initialFields={initialFields}
            options={options}
            returnPath={back.to}
          />
        )
      ) : (
        <EmptyState
          title="Assignment data incomplete"
          message="This recorded assignment cannot initialize the edit form."
        />
      )}
    </>
  )
}
