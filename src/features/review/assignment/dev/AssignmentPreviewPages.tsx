import { useContext, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import { Banner, Button, ButtonLink, DescriptionList, Modal, TextField } from '@/shared/components'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import type { CreatedQuarantineAssignment } from '../../domain/models'
import { canModifyPreWorkAssignment } from '../../domain/rules'
import { errorText } from '../../presentation/components/format'
import { IdLink } from '../../presentation/components/parts'
import { useSafeToast } from '../../presentation/components/useSafeToast'
import { DecisionHistoryPage } from '../../presentation/pages/DecisionHistoryPage'
import { useReviewActions } from '../../presentation/services/queries'
import { ReviewContext } from '../../presentation/services/reviewServices'
import { AssignmentDetails } from '../presentation/AssignmentDetails'
import { assignmentEditFields } from '../presentation/assignmentDraftEditModel'
import { AssignmentHistory } from '../presentation/AssignmentHistory'
import { AssignmentList } from '../presentation/AssignmentList'
import { assignmentDisplayId, type AssignmentListFilters } from '../presentation/assignmentListModel'
import {
  recordedDivision,
  recordedWorker,
  scopedAssignmentIdentityIndex,
  type AssignmentReadFixture,
  type AssignmentReadRecord,
} from '../presentation/assignmentReadModel'
import { assignmentDraftEditOptions } from './assignmentDraftPreviewOptions'
import {
  assignmentDetailsSearch,
  assignmentFilterSearch,
  assignmentHistoryOrigin,
  assignmentReturnLink,
  readAssignmentFilters,
} from './assignmentPreviewContext'
import {
  assignmentDetailPath,
  assignmentDraftEditPath,
  assignmentDraftPath,
  readAssignmentRouteIdentity,
} from './assignmentPreviewPaths'
import { assignmentWorkspace } from './assignmentPreviewWorkspace'
import { useLiveAssignmentFixture } from './useLiveAssignmentFixture'

export function AssignmentListPreview({ fixture: baseFixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture }) {
  const { fixture } = useLiveAssignmentFixture(baseFixture, true)
  const { search, key } = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const [pending, setPending] = useState<{ key: string; filters?: AssignmentListFilters }>({ key })
  let draft = pending.filters
  if (key !== pending.key) {
    // Keep the latest keystrokes while intermediate replacements commit. POP restores its own URL.
    if (navigationType !== 'REPLACE' || (draft && assignmentFilterSearch(draft) === search)) draft = undefined
    setPending({ key, filters: draft })
  }
  const index = scopedAssignmentIdentityIndex(fixture)
  return <AssignmentList fixture={fixture} navigation={{
    filters: draft ?? readAssignmentFilters(search),
    onFiltersChange: (filters) => {
      const next = assignmentFilterSearch(filters)
      if (next === (draft ? assignmentFilterSearch(draft) : search)) return
      setPending({ key, filters })
      void navigate({ search: next }, { replace: true })
    },
    renderDraftAction: (filters) => <ButtonLink to={assignmentDraftPath + assignmentFilterSearch(filters)}>
      Preview new assignment
    </ButtonLink>,
    renderAssignment: (id, filters) => {
      const path = index.get(id) && assignmentDetailPath(id)
      const label = assignmentDisplayId(id)
      return path ? <IdLink to={path + assignmentFilterSearch(filters)}>{label}</IdLink> : label
    },
  }} />
}

export function AssignmentDetailsPreview({ fixture: baseFixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture }) {
  const review = useContext(ReviewContext)
  const { fixture, quarantineById, refresh } = useLiveAssignmentFixture(baseFixture)
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const toast = useSafeToast()
  const options = assignmentDraftEditOptions(fixture.scope)
  const back = assignmentReturnLink(search)

  return (
    <AssignmentDetails
      fixture={fixture}
      assignmentId={readAssignmentRouteIdentity(pathname)}
      back={back}
      renderActions={(record) => {
        const linkedQuarantine = quarantineById.get(record.id)
        const modifiable = canModifyPreWorkAssignment(record)
        const canEditNormal = !linkedQuarantine && Boolean(assignmentEditFields(record, options))
        const canEditQuarantine = Boolean(linkedQuarantine && modifiable)
        const editPath = (canEditNormal || canEditQuarantine) ? assignmentDraftEditPath(record.id) : undefined
        const canRemove = Boolean(review?.port && modifiable)

        if (!linkedQuarantine && !editPath && !canRemove) return null
        return (
          <>
            {linkedQuarantine && (
              <ButtonLink variant="secondary" to={reviewPreviewPaths.divisionQuarantine(linkedQuarantine.quarantineId)}>
                View Quarantine {linkedQuarantine.quarantineId}
              </ButtonLink>
            )}
            {editPath && (
              <ButtonLink variant="secondary" to={editPath + assignmentDetailsSearch(search)}>
                Edit Assignment
              </ButtonLink>
            )}
            {canRemove && (
              <RemoveAssignmentAction
                record={record}
                fixture={fixture}
                quarantineAssignment={linkedQuarantine}
                onRemoved={() => {
                  refresh()
                  toast.show({
                    tone: 'success',
                    title: `${record.id} removed`,
                    message: 'The assignment was cancelled and recorded in Assignment History.',
                  })
                  navigate(back.to)
                }}
              />
            )}
          </>
        )
      }}
    />
  )
}

function RemoveAssignmentAction({
  record,
  fixture,
  quarantineAssignment,
  onRemoved,
}: {
  record: AssignmentReadRecord
  fixture: AssignmentReadFixture
  quarantineAssignment?: CreatedQuarantineAssignment
  onRemoved: () => void
}) {
  const actions = useReviewActions()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)

  const pending = actions.removeQuarantineAssignment.isPending || actions.removeFieldworkAssignment.isPending

  async function confirmRemove() {
    if (!reason.trim()) {
      setReasonError('Enter a cancellation reason')
      return
    }
    setReasonError(null)
    setFailure(null)
    const meta = { expectedVersion: record.version ?? 1, idempotencyKey }
    try {
      if (quarantineAssignment) {
        await actions.removeQuarantineAssignment.mutateAsync({
          id: record.id,
          input: { reason },
          meta,
        })
      } else {
        await actions.removeFieldworkAssignment.mutateAsync({
          id: record.id,
          input: { reason },
          meta,
        })
      }
      setOpen(false)
      onRemoved()
    } catch (error) {
      setFailure(errorText(error))
    }
  }

  return (
    <>
      <Button
        variant="destructiveOutline"
        onClick={() => {
          setReason('')
          setReasonError(null)
          setFailure(null)
          setIdempotencyKey(newIdempotencyKey())
          setOpen(true)
        }}
      >
        Remove Assignment
      </Button>
      <Modal
        open={open}
        title={`Remove assignment ${record.id}?`}
        description={
          record.status === 'draft'
            ? 'This draft is marked Cancelled, removed from active assignment views, and preserved in Assignment History.'
            : 'The Field Worker has not started this assignment. Removing it cancels the assignment, removes it from active views, and preserves its audit history.'
        }
        dismissible={!pending}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              Keep assignment
            </Button>
            <Button variant="destructive" loading={pending} onClick={() => void confirmRemove()}>
              Confirm removal
            </Button>
          </>
        }
      >
        <DescriptionList
          items={[
            { label: 'Assignment ID', value: record.id },
            { label: 'Title', value: record.title },
            { label: 'Division', value: recordedDivision(fixture, record) },
            { label: 'Field worker', value: recordedWorker(record) },
            ...(quarantineAssignment ? [{ label: 'Quarantine ID', value: quarantineAssignment.quarantineId }] : []),
          ]}
        />
        {failure && <Banner tone="error">{failure}</Banner>}
        <TextField
          label="Cancellation reason"
          required
          placeholder="Explain why this assignment is being removed"
          value={reason}
          error={reasonError ?? undefined}
          onChange={(event) => {
            setReason(event.target.value)
            setReasonError(null)
          }}
        />
      </Modal>
    </>
  )
}

export function AssignmentDecisionHistoryPreview() {
  const { fixture } = useLiveAssignmentFixture(assignmentWorkspace)
  return (
    <DecisionHistoryPage
      assignmentHistorySection={
        <AssignmentHistory
          fixture={fixture}
          embedded
          renderAssignment={(id) => {
            const path = assignmentDetailPath(id)
            const label = assignmentDisplayId(id)
            return path ? <IdLink to={path + assignmentHistoryOrigin}>{label}</IdLink> : label
          }}
        />
      }
    />
  )
}
