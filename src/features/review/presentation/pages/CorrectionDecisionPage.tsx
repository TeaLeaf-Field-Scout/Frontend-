import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  EmptyState,
  PageHeader,
  SelectField,
  TextAreaField,
} from '@/shared/components'
import { useSafeToast } from '../components/useSafeToast'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { REJECTION_REASONS } from '../../domain/checklist'
import type { Correction } from '../../domain/models'
import {
  approveErrors,
  canApproveCorrection,
  canRejectCorrection,
  rejectErrors,
  type FieldErrors,
} from '../../domain/rules'
import { CorrectionStatusBadge } from '../components/badges'
import { CorrectionReadBoundary } from '../components/CorrectionReadBoundary'
import { errorText, formatDate, isConflict } from '../components/format'
import { FieldError, Fields } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewActions, useReviewWorkspace } from '../services/queries'

export type CorrectionDecisionKind = 'approve' | 'reject'

/** REV-10 Approve Correction and REV-11 Reject Correction. */
export function CorrectionDecisionPage({ kind }: { kind: CorrectionDecisionKind }) {
  const { correctionId } = useParams()
  const { search } = useLocation()
  const queue = reviewPreviewPaths.correctionQueue(search)

  return (
    <div className={styles.page}>
      <CorrectionReadBoundary
        id={correctionId}
        queue={queue}
        label={kind === 'approve' ? 'approve correction' : 'reject correction'}
      >
        {(correction) => {
          const detailPath = reviewPreviewPaths.correction(correction.id, search)
          const eligible = kind === 'approve' ? canApproveCorrection(correction.status) : canRejectCorrection(correction.status)
          return eligible ? (
            <CorrectionDecisionForm
              key={`${correction.id}-${correction.version}`}
              kind={kind}
              correction={correction}
              search={search}
            />
          ) : (
            <>
              <PageHeader
                back={{ to: detailPath, label: 'Back to correction' }}
                title={kind === 'approve' ? 'Approve Correction' : 'Reject Correction'}
                subtitle={correction.id}
              />
              <EmptyState
                title={kind === 'approve' ? 'This correction cannot be approved' : 'This correction cannot be rejected'}
                message={
                  <>
                    {correction.id} is <CorrectionStatusBadge status={correction.status} />.{' '}
                    {kind === 'approve'
                      ? 'Only a resubmitted revision can be approved.'
                      : 'Only requested or resubmitted corrections can be rejected.'}
                  </>
                }
                icon="info"
                action={
                  <ButtonLink variant="secondary" to={detailPath}>
                    Back to correction
                  </ButtonLink>
                }
              />
            </>
          )
        }}
      </CorrectionReadBoundary>
    </div>
  )
}

function CorrectionDecisionForm({
  kind,
  correction: c,
  search,
}: {
  kind: CorrectionDecisionKind
  correction: Correction
  search: string
}) {
  const navigate = useNavigate()
  const toast = useSafeToast()
  const actions = useReviewActions()
  const workspace = useReviewWorkspace()
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<unknown>(null)
  const [compared, setCompared] = useState(false)
  const [unchanged, setUnchanged] = useState(false)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0])
  const [message, setMessage] = useState('')
  const [notify, setNotify] = useState(true)

  const o = c.observation
  const detailPath = reviewPreviewPaths.correction(c.id, search)
  const pending = actions.approve.isPending || actions.reject.isPending

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    const found =
      kind === 'approve'
        ? approveErrors({ comparedRevisions: compared, originalUnchanged: unchanged, note })
        : rejectErrors({ reason, message, notifyFieldWorker: notify })
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const meta = { expectedVersion: c.version, idempotencyKey }
    try {
      if (kind === 'approve') {
        await actions.approve.mutateAsync({
          id: c.id,
          input: { comparedRevisions: compared, originalUnchanged: unchanged, note },
          meta,
        })
        toast.show({
          tone: 'success',
          title: `${c.id} approved`,
          message: 'Approved, not applied. The review stays Correction Requested until RevisionApplied.',
        })
      } else {
        await actions.reject.mutateAsync({
          id: c.id,
          input: { reason, message, notifyFieldWorker: notify },
          meta,
        })
        toast.show({
          tone: 'success',
          title: `${c.id} rejected`,
          message: 'The original observation and evidence are unchanged.',
        })
      }
      navigate(detailPath)
    } catch (error) {
      setFailure(error)
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={kind === 'approve' ? 'Approve correction' : 'Reject correction'} className={styles.page}>
      <PageHeader
        back={{ to: detailPath, label: 'Back to correction' }}
        title={kind === 'approve' ? 'Approve Correction' : 'Reject Correction'}
        subtitle={
          kind === 'approve'
            ? `${c.id} · ${o.id} · revision ${c.requestedRevision}${c.revision ? ` (${c.revision.id})` : ''}`
            : `${c.id} · ${o.id} · ${o.division.name} (${o.division.id})`
        }
        actions={
          <>
            <ButtonLink variant="secondary" to={detailPath}>
              Cancel
            </ButtonLink>
            <Button
              type="submit"
              variant={kind === 'approve' ? 'primary' : 'destructive'}
              icon={kind === 'approve' ? 'check' : 'x'}
              loading={pending}
            >
              {kind === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
            </Button>
          </>
        }
      />
      {failure ? (
        isConflict(failure) ? (
          <Banner
            tone="warning"
            title="This correction changed"
            action={
              <Button variant="secondary" icon="refresh" onClick={() => void workspace.refetch()}>
                Refresh correction
              </Button>
            }
          >
            {errorText(failure)} No decision was recorded.
          </Banner>
        ) : (
          <Banner tone="error" title="The decision was not recorded">
            {errorText(failure)} Your entries are kept; you can try again.
          </Banner>
        )
      ) : null}
      <div className={styles.decisionGrid}>
        {kind === 'approve' ? (
          <Card title="Approval notice">
            <Banner tone="warning">
              The correction is marked Approved; the revision is applied when RevisionApplied is received.
            </Banner>
          </Card>
        ) : (
          <Card title="Correction summary">
            <Fields
              items={[
                { label: 'Correction', value: c.id },
                { label: 'Observation', value: o.id },
                { label: 'Requested', value: formatDate(c.requestedAt) },
                { label: 'Status', value: <CorrectionStatusBadge status={c.status} /> },
              ]}
            />
            <h3 className={styles.subheading}>Reason</h3>
            <p className={styles.reason}>{c.message}</p>
          </Card>
        )}
        <div className={styles.stack}>
          <Card title={kind === 'approve' ? 'Approval' : 'Rejection'}>
            {kind === 'approve' ? (
              <div className={styles.form}>
                <fieldset className={styles.fieldset} aria-describedby={errors.confirmations ? 'confirm-error' : undefined}>
                  <legend>Confirm before approving</legend>
                  <Checkbox
                    label="I compared the original and revised data"
                    checked={compared}
                    onChange={(event) => {
                      setCompared(event.target.checked)
                      setErrors((curr) => ({ ...curr, confirmations: '' }))
                    }}
                  />
                  <Checkbox
                    label="Original evidence is unchanged"
                    checked={unchanged}
                    onChange={(event) => {
                      setUnchanged(event.target.checked)
                      setErrors((curr) => ({ ...curr, confirmations: '' }))
                    }}
                  />
                  <FieldError id="confirm-error" message={errors.confirmations || undefined} />
                </fieldset>
                <TextAreaField
                  label="Approval note (optional)"
                  placeholder="Add a note for the decision history"
                  rows={4}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
            ) : (
              <div className={styles.form}>
                <SelectField
                  label="Reason"
                  required
                  options={REJECTION_REASONS.map((value) => ({ value, label: value }))}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  error={errors.reason}
                />
                <TextAreaField
                  label="Message to field worker"
                  required
                  placeholder="Explain what is still missing"
                  rows={4}
                  value={message}
                  onChange={(event) => {
                    setMessage(event.target.value)
                    setErrors((curr) => ({ ...curr, message: '' }))
                  }}
                  error={errors.message || undefined}
                />
                <Checkbox
                  label={`Notify field worker (${o.fieldWorker.fullName})`}
                  checked={notify}
                  onChange={(event) => setNotify(event.target.checked)}
                />
              </div>
            )}
          </Card>
          <p className={styles.resulting}>
            Correction status becomes:{' '}
            {kind === 'approve' ? (
              <>
                <CorrectionStatusBadge status="approved" /> (not Applied)
              </>
            ) : (
              <CorrectionStatusBadge status="rejected" />
            )}
          </p>
        </div>
      </div>
    </form>
  )
}
