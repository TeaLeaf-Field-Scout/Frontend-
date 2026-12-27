import { useState, type ComponentProps, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router'
import { EvidenceImage } from '@/features/capture'
import { newIdempotencyKey } from '@/shared/api'
import {
  Badge,
  Banner,
  Button,
  ButtonLink,
  Card,
  DataTable,
  Modal,
  PageHeader,
  TextAreaField,
  Timeline,
  usePageBreadcrumbs,
} from '@/shared/components'
import { useSafeToast } from '../components/useSafeToast'
import { archivedObservationOrigin, observationNavigationState, queueReturnState } from '../../dev/observationQueueNavigation'
import {
  divisionQuarantineLinkPath,
  historyPath,
  observationEvidencePath,
  reviewPreviewPaths,
} from '../../dev/reviewPreviewPaths'
import { matchesEvidenceObservation } from '../../domain/observationEvidence'
import {
  allowedDecisions,
  canEndProcess,
  canStartReview,
  isObservationArchived,
  scopedWorkspaceObservation,
  type ObservationDecision,
} from '../../domain/rules'
import {
  REVIEW_STATUS_LABEL,
  WORKFLOW_TARGET_LABEL,
  type ObservationReview,
  type ReviewRevision,
} from '../../domain/models'
import { OutcomeBadge, ReviewStatusBadge } from '../components/badges'
import { errorText, formatDateTime, notRecorded, validatedRecordedDate } from '../components/format'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { Fields, IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useClaimObservation, useReviewActions, useReviewWorkspace } from '../services/queries'

type ButtonLinkProps = ComponentProps<typeof ButtonLink>

const DECISION_BUTTONS: Array<{
  decision: ObservationDecision
  label: string
  route: Parameters<typeof reviewPreviewPaths.decision>[1]
  icon: ButtonLinkProps['icon']
  variant?: ButtonLinkProps['variant']
}> = [
  { decision: 'verify', label: 'Verify Observation', route: 'verify', icon: 'check' },
  { decision: 'flag', label: 'Flag Observation', route: 'flag', icon: 'flag', variant: 'destructiveOutline' },
  { decision: 'requestCorrection', label: 'Request Correction', route: 'request-correction', icon: 'edit' },
  { decision: 'refer', label: 'Refer to Expert', route: 'refer', icon: 'send' },
]

export function ObservationReviewPage({ preview = false }: { preview?: boolean } = {}) {
  const { observationId } = useParams()
  const { search } = useLocation()
  usePageBreadcrumbs([{ label: 'Review' }, { label: 'Observation Review' }, ...(observationId ? [{ label: observationId }] : [])])
  return (
    <ObservationReadBoundary observationId={observationId}>
      {(review) => <ReviewView review={review} previewSearch={preview ? search : undefined} />}
    </ObservationReadBoundary>
  )
}

function ReviewView({ review, previewSearch }: { review: ObservationReview; previewSearch?: string }) {
  const { state } = useLocation()
  const origin = observationNavigationState(state)
  const { observation: o } = review
  const events = review.history.filter((step) => step.state === 'done' && step.id !== 'pending')
  const validRevisionIds = review.revisions.every((revision) => revision.id?.trim() && revision.observationId === o.id)
    && new Set(review.revisions.map(({ id }) => id)).size === review.revisions.length
  const matchingRevision = review.revisions.find(({ number }) => number === o.revisionNumber)
  const latest = validRevisionIds && Number.isSafeInteger(o.revisionNumber) && o.revisionNumber > 0
    && !review.revisions.some((revision) => revision !== matchingRevision && revision.number === o.revisionNumber)
    ? matchingRevision
    : undefined
  const canCompare = previewSearch !== undefined && review.revisions.length > 1 && validRevisionIds
  const back = previewSearch === undefined ? undefined : origin === archivedObservationOrigin
    ? { to: historyPath, label: 'Back to History' }
    : { to: reviewPreviewPaths.queue(previewSearch), label: 'Back to Queue', state: queueReturnState(state) }
  const quarantineLink = previewSearch !== undefined && review.divisionQuarantine
    ? divisionQuarantineLinkPath(review.divisionQuarantine.id)
    : undefined

  return (
    <div className={styles.page}>
      <PageHeader
        back={back}
        title={`Observation Review · ${o.id}`}
        subtitle={`${o.division.name} (${o.division.id}) · captured ${formatDateTime(o.capturedAt)} · ${review.reviewId} · version ${review.version}`}
        actions={
          <>
            {o.archivedAt && <Badge tone="neutral">Archived observation</Badge>}
            {canCompare && <ButtonLink variant="secondary" icon="columns" to={reviewPreviewPaths.compare(o.id, previewSearch)} state={origin}>Compare Versions</ButtonLink>}
          </>
        }
      />
      {previewSearch === undefined ? (
        <Banner tone="info" title="Development preview · Read-only">
          This page displays demonstration records and their recorded history.
        </Banner>
      ) : (
        <ReviewActionsCard
          review={review}
          latestRevision={latest}
          previewSearch={previewSearch}
          navigationState={origin}
        />
      )}
      <div className={styles.reviewGrid}>
        <div className={styles.stack}>
          <EvidenceCard
            revision={latest}
            evidence={review.evidence}
            showRevisionBadges={o.reviewStatus === 'resubmitted' && review.revisions.length > 1}
            pending={latest ? isPendingCandidate(review, latest) : false}
            viewer={previewSearch !== undefined && latest && (
              <EvidenceViewerLink observation={o} revisionId={latest.id} search={previewSearch} />
            )}
          />
          <ExpertReviewCard review={review} />
        </div>
        <div className={styles.stack}>
          <Card title="Observation">
            <Fields items={[
              { label: 'Observation ID', value: o.id },
              { label: 'Review status', value: <ReviewStatusBadge status={o.reviewStatus} /> },
              { label: 'Tea estate', value: `${o.estate.name} (${o.estate.id})` },
              { label: 'Division', value: `${o.division.name} (${o.division.id})` },
              ...(previewSearch !== undefined
                ? [{
                    label: 'Division operations',
                    value: review.divisionQuarantine ? (
                      <>
                        <Badge tone="danger">Restricted Operations</Badge>{' '}
                        {quarantineLink ? <IdLink to={quarantineLink}>{review.divisionQuarantine.id}</IdLink> : review.divisionQuarantine.id}
                      </>
                    ) : (
                      <Badge tone="success">Normal Operations</Badge>
                    ),
                  }]
                : []),
              { label: 'Field worker', value: `${o.fieldWorker.fullName} (${o.fieldWorker.id})` },
              { label: 'Captured', value: formatDateTime(o.capturedAt) },
              { label: 'Suspected disease', value: `${o.suspectedDisease.name} (${o.suspectedDisease.id})` },
              { label: 'Catalog version', value: o.catalogVersion },
              { label: 'GPS accuracy', value: `±${o.gpsAccuracyM} m` },
              { label: 'Fieldwork assignment', value: o.assignmentId ?? 'Independent observation' },
              ...(o.archivedAt ? [{ label: 'Archived', value: validatedRecordedDate(o.archivedAt)?.label ?? notRecorded }] : []),
              ...(o.processEndedAt ? [{ label: 'Process ended', value: formatDateTime(o.processEndedAt) }] : []),
            ]} />
            <h3 className={styles.subheading}>Latest submitted symptoms and field note</h3>
            <Fields items={[
              { label: 'Symptoms', value: latest?.symptoms.join(', ') || 'Not recorded' },
              { label: 'Field note', value: latest?.note ?? 'Not recorded' },
            ]} />
          </Card>
          <Card title="Review history">
            {events.length ? (
              <Timeline label="Recorded Review events" items={events.map((step) => ({
                id: step.id,
                title: step.title,
                state: step.state,
                detail: [step.by, step.at && formatDateTime(step.at), step.detail].filter(Boolean).join(' · '),
              }))} />
            ) : <p className={styles.muted}>No Review events recorded.</p>}
          </Card>
        </div>
      </div>
      <RevisionHistory review={review} latestRevisionId={latest?.id} />
      <ObservationDecisions revisions={review.revisions} />
    </div>
  )
}

function ReviewActionsCard({
  review,
  latestRevision,
  previewSearch,
  navigationState,
}: {
  review: ObservationReview
  latestRevision: ReviewRevision | undefined
  previewSearch: string
  navigationState: unknown
}) {
  const { observation: o } = review
  const claim = useClaimObservation()
  const actions = useReviewActions()
  const toast = useSafeToast()

  const [confirmingClaim, setConfirmingClaim] = useState(false)
  const [confirmingEnd, setConfirmingEnd] = useState(false)
  const [endReason, setEndReason] = useState('')
  const [endReasonError, setEndReasonError] = useState<string | null>(null)
  const [endFailure, setEndFailure] = useState<unknown>(null)
  const [endIdempotencyKey, setEndIdempotencyKey] = useState(newIdempotencyKey)

  const hasValidRevision = latestRevision !== undefined
  const archived = isObservationArchived(o)
  const claimable = hasValidRevision && !archived && canStartReview(o.reviewStatus)
  const decisions = hasValidRevision && !archived ? allowedDecisions(o.reviewStatus) : []
  const buttons = DECISION_BUTTONS.filter((item) => decisions.includes(item.decision))
  const endable = hasValidRevision && canEndProcess(o.reviewStatus, o.processEndedAt, o.archivedAt)
  const corrected = review.revisions.length > 1

  function confirmClaim() {
    claim.mutate(o.id, {
      onSuccess: () => {
        setConfirmingClaim(false)
        toast.show({
          tone: 'success',
          title: `${o.id} claimed for review`,
          message: 'Status changed to In Review. Review decision controls are now available.',
        })
      },
      onError: () => {
        setConfirmingClaim(false)
      },
    })
  }

  async function confirmEndProcess() {
    if (!endReason.trim()) {
      setEndReasonError('Enter the reason for ending the process')
      return
    }
    setEndFailure(null)
    try {
      await actions.endProcess.mutateAsync({
        id: o.id,
        input: { reason: endReason },
        meta: { expectedVersion: review.version, idempotencyKey: endIdempotencyKey },
      })
      setConfirmingEnd(false)
      setEndReason('')
      toast.show({
        tone: 'success',
        title: `${o.id} process ended`,
        message: 'Added to Observation History. Its status, diagnosis and history are unchanged.',
      })
    } catch (error) {
      setEndFailure(error)
    }
  }

  return (
    <Card title="Review actions">
      {claim.isError && (
        <Banner tone="error" title="This observation could not be claimed for review">
          {errorText(claim.error)}
        </Banner>
      )}
      {!confirmingEnd && endFailure !== null && (
        <Banner tone="error" title="The process was not ended">
          {errorText(endFailure)}
        </Banner>
      )}

      {!hasValidRevision ? (
        <p className={styles.note}>
          Review actions are unavailable because the latest submitted revision could not be uniquely verified.
        </p>
      ) : archived ? (
        <p className={styles.note}>
          This observation is archived in Observation History and is strictly read-only.
        </p>
      ) : claimable ? (
        <div className={styles.chipsInline}>
          <span className={styles.note}>
            {REVIEW_STATUS_LABEL[o.reviewStatus]}
            {corrected && latestRevision ? ` · version ${latestRevision.number}` : ''}
          </span>
          <Button icon="eye" loading={claim.isPending} onClick={() => setConfirmingClaim(true)}>
            Claim for Review
          </Button>
        </div>
      ) : (
        <div className={styles.stack}>
          {buttons.length > 0 && (
            <div className={styles.chipsInline}>
              {buttons.map((button) => (
                <ButtonLink
                  key={button.decision}
                  variant={button.variant}
                  icon={button.icon}
                  to={reviewPreviewPaths.decision(o.id, button.route, previewSearch)}
                  state={navigationState}
                >
                  {button.label}
                </ButtonLink>
              ))}
            </div>
          )}

          {o.reviewStatus === 'correction_requested' && (
            <p className={styles.note}>
              A correction has been requested. Waiting for the field worker to resubmit.
              {review.correctionId && (
                <>
                  {' '}Correction:{' '}
                  <IdLink to={reviewPreviewPaths.correction(review.correctionId)}>{review.correctionId}</IdLink>
                </>
              )}
            </p>
          )}

          {(o.reviewStatus === 'referred' || o.reviewStatus === 'decision') && (
            <p className={styles.note}>
              {o.reviewStatus === 'decision'
                ? 'The expert decision is recorded (read-only). Review the diagnosis details or complete the review with End Process.'
                : 'Referred to a disease expert. Waiting for the expert to confirm a diagnosis, or complete the review handoff with End Process.'}
              {review.referralId && (
                <>
                  {' '}Referral:{' '}
                  <IdLink to={reviewPreviewPaths.referrals(`?sent=${encodeURIComponent(review.referralId)}`)}>
                    {review.referralId}
                  </IdLink>
                </>
              )}
            </p>
          )}

          <div className={styles.chipsInline}>
            {o.reviewStatus === 'decision' && review.referralId && (
              <ButtonLink variant="secondary" icon="eye" to={reviewPreviewPaths.expertDiagnosis(review.referralId)}>
                View Decision
              </ButtonLink>
            )}
            {endable && (
              <Button
                icon="check"
                onClick={() => {
                  setEndReason('')
                  setEndReasonError(null)
                  setEndFailure(null)
                  setEndIdempotencyKey(newIdempotencyKey())
                  setConfirmingEnd(true)
                }}
              >
                End Process
              </Button>
            )}
          </div>

          {corrected && latestRevision && buttons.length > 0 && (
            <p className={styles.caption}>
              Decision applies to version {latestRevision.number} ({latestRevision.id}).
            </p>
          )}
        </div>
      )}

      <Modal
        open={confirmingClaim}
        title="Claim this observation for review?"
        onClose={() => setConfirmingClaim(false)}
        dismissible={!claim.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmingClaim(false)} disabled={claim.isPending}>
              Cancel
            </Button>
            <Button loading={claim.isPending} onClick={confirmClaim}>
              Confirm Claim
            </Button>
          </>
        }
      >
        <Fields
          items={[
            { label: 'Observation ID', value: o.id },
            { label: 'Division', value: `${o.division.name} (${o.division.id})` },
            { label: 'Field worker', value: o.fieldWorker.fullName },
            { label: 'Status', value: <ReviewStatusBadge status={o.reviewStatus} /> },
          ]}
        />
        <p>The observation moves to In Review. Its submitted evidence is not changed.</p>
      </Modal>

      <Modal
        open={confirmingEnd}
        title="End the process for this observation?"
        onClose={() => setConfirmingEnd(false)}
        dismissible={!actions.endProcess.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmingEnd(false)} disabled={actions.endProcess.isPending}>
              Cancel
            </Button>
            <Button loading={actions.endProcess.isPending} onClick={() => void confirmEndProcess()}>
              Confirm End Process
            </Button>
          </>
        }
      >
        <Fields
          items={[
            { label: 'Observation ID', value: o.id },
            { label: 'Division', value: `${o.division.name} (${o.division.id})` },
            { label: 'Field worker', value: o.fieldWorker.fullName },
            { label: 'Review status', value: <ReviewStatusBadge status={o.reviewStatus} /> },
            ...(review.expertDiagnosis
              ? [{ label: 'Expert diagnosis', value: `${review.expertDiagnosis.disease.name} · ${review.expertDiagnosis.caseId ?? review.expertDiagnosis.referralId}` }]
              : review.referral
                ? [{ label: 'Expert referral', value: `${review.referral.id} · ${review.referral.expert}` }]
                : []),
          ]}
        />
        <p>
          Ending the process closes further processing of this observation and adds it to Observation History. Its status, referral, diagnosis and history are kept unchanged.
        </p>
        {endFailure !== null && (
          <Banner tone="error" title="The process was not ended">
            {errorText(endFailure)}
          </Banner>
        )}
        <TextAreaField
          label="Completion reason"
          required
          rows={3}
          value={endReason}
          error={endReasonError ?? undefined}
          onChange={(event) => {
            setEndReason(event.target.value)
            setEndReasonError(null)
          }}
        />
      </Modal>
    </Card>
  )
}

function isPendingCandidate(review: ObservationReview, revision: ReviewRevision): boolean {
  return review.requests.some((request) => request.correctionId === revision.correctionId
    && request.requestedRevision === revision.number
    && (request.status === 'resubmitted' || request.status === 'approved'))
}

function EvidenceViewerLink({ observation, revisionId, search }: {
  observation: ObservationReview['observation']; revisionId: string; search: string
}) {
  const { state } = useLocation()
  const workspace = useReviewWorkspace()
  const recorded = workspace.isSuccess ? scopedWorkspaceObservation(workspace.data, observation.id) : undefined
  const path = recorded && matchesEvidenceObservation(recorded, observation)
    ? observationEvidencePath(observation.id, revisionId, search) : undefined
  return path ? <div><ButtonLink variant="secondary" icon="image" to={path} state={observationNavigationState(state)}>Open evidence viewer</ButtonLink></div> : null
}

function EvidenceCard({ revision, evidence, showRevisionBadges, pending, viewer }: {
  revision?: ReviewRevision
  evidence: ObservationReview['evidence']
  showRevisionBadges: boolean
  pending: boolean
  viewer?: ReactNode
}) {
  const photo = revision?.photo
  const assetSource = evidence?.imageId === photo?.imageId ? evidence?.imageSource : undefined
  // The observation-level receipt belongs to the original upload. Reusing an image
  // in a later snapshot does not supply a receipt for that submission.
  const receivedAt = revision?.number === 1 && revision.correctionId === null
    && photo && evidence?.imageId === photo.imageId && evidence.receivedAt === revision.submittedAt
    ? evidence.receivedAt
    : null
  const coordinates = revision?.gps.split(' · ')[0]
  return (
    <Card title="Evidence">
      <div className={styles.stack}>
        {revision ? (
          <div className={styles.evidenceRevision}>
            <h3 className={styles.subheading}>Revision {revision.number} · {revision.id}</h3>
            {showRevisionBadges && (
              <div className={styles.chipsInline}>
                <Badge tone="teal">Latest submitted</Badge>
                {pending && <Badge tone="warning">Pending candidate</Badge>}
              </div>
            )}
            <EvidenceImage evidence={photo && { ...photo, imageSource: assetSource }} />
            {photo && <p className={styles.caption}>Evidence ID {photo.imageId}</p>}
            {viewer}
          </div>
        ) : <p role="status" className={styles.muted}>Latest submitted revision unavailable.</p>}
        <Fields items={[
          { label: 'GPS coordinates', value: coordinates && coordinates !== 'Coordinates not provided' ? coordinates : 'Not recorded' },
          { label: 'Evidence received', value: receivedAt ? formatDateTime(receivedAt) : 'Not recorded' },
        ]} />
      </div>
    </Card>
  )
}

function ExpertReviewCard({ review }: { review: ObservationReview }) {
  const { referral, referralId, expertDecision, expertDiagnosis: diagnosis } = review
  const diagnosedAt = diagnosis?.diagnosedAt ?? expertDecision?.decidedAt
  return (
    <Card title="Referral and expert diagnosis">
      {referralId || referral ? (
        <Fields items={[
          { label: 'Referral', value: referral?.id ?? referralId },
          { label: 'Case', value: referral?.caseId ?? 'Not linked' },
          { label: 'Expert', value: referral?.expert ?? 'Not recorded' },
          { label: 'Diagnosis status', value: diagnosis?.caseStatus ?? (expertDecision ? 'Expert decision recorded' : referral?.caseId ? 'Awaiting diagnosis' : 'Pending case link') },
        ]} />
      ) : <p className={styles.muted}>No expert referral recorded.</p>}
      {(diagnosis || expertDecision) && (
        <>
          <h3 className={styles.subheading}>Recorded expert diagnosis</h3>
          <Fields items={[
            { label: 'Confirmed disease', value: diagnosis ? `${diagnosis.disease.name} (${diagnosis.disease.id})` : expertDecision?.disease },
            { label: 'Diagnosed', value: diagnosedAt ? formatDateTime(diagnosedAt) : 'Not recorded' },
            { label: 'Severity', value: diagnosis?.severity ?? 'Not recorded' },
            { label: 'Clinical findings', value: diagnosis?.clinicalFindings || expertDecision?.statement || 'Not recorded' },
            ...(diagnosis?.recommendedAction ? [{ label: 'Recommended action', value: diagnosis.recommendedAction }] : []),
          ]} />
        </>
      )}
    </Card>
  )
}

function RevisionHistory({ review, latestRevisionId }: { review: ObservationReview; latestRevisionId?: string }) {
  // Invalid revision IDs can still be shown as recorded. The display key keeps
  // those rows distinct and is never used to resolve the latest revision.
  const rows = review.revisions.map((revision, index) => ({ revision, key: `${revision.id}:${index}` }))
  return (
    <Card title="Revision history">
      <DataTable
        caption="Submitted revisions"
        rows={rows}
        rowKey={({ key }) => key}
        empty="No submission revisions recorded."
        columns={[
          { id: 'revision', header: 'Revision', cell: ({ revision }) => `V${revision.number} · ${revision.id?.trim() ? revision.id : 'ID unavailable'}` },
          { id: 'submission', header: 'Submission', cell: ({ revision: row }) => [
              row.number === 1 && row.correctionId === null && 'Original submission',
              latestRevisionId !== undefined && row.id === latestRevisionId && 'Latest submitted',
              isPendingCandidate(review, row) && 'Pending candidate',
            ].filter(Boolean).join(' · ') || (latestRevisionId ? 'Earlier submission' : '—') },
          { id: 'submitted', header: 'Submitted', cell: ({ revision }) => formatDateTime(revision.submittedAt) },
          { id: 'status', header: 'Recorded status', cell: ({ revision }) => revision.statusLabel },
          { id: 'correction', header: 'Correction', cell: ({ revision }) => revision.correctionId ?? 'None' },
          { id: 'note', header: 'Field note', cell: ({ revision }) => revision.note ?? 'Not recorded' },
        ]}
      />
    </Card>
  )
}

type DecisionRow = ReviewRevision['decisions'][number] & { revision: ReviewRevision }

function ObservationDecisions({ revisions }: { revisions: ReviewRevision[] }) {
  const rows: DecisionRow[] = revisions.flatMap((revision) => revision.decisions.map((decision) => ({ ...decision, revision }))).reverse()
  return (
    <Card title="Decision history">
      <DataTable
        caption="Decisions on this observation"
        rows={rows}
        rowKey={(row) => row.id}
        empty="No decisions recorded."
        columns={[
          { id: 'date', header: 'Date', cell: (row) => formatDateTime(row.decidedAt) },
          { id: 'revision', header: 'Revision', cell: (row) => `V${row.revision.number} · ${row.revision.id}` },
          { id: 'decision', header: 'Decision', cell: (row) => <OutcomeBadge outcome={row.outcome} /> },
          { id: 'change', header: 'Status change', cell: (row) => row.transition
            ? `${WORKFLOW_TARGET_LABEL[row.transition.from]} → ${WORKFLOW_TARGET_LABEL[row.transition.to]}` : '—' },
          { id: 'by', header: 'Decided by', cell: (row) => row.actorRole ? `${row.decidedBy} · ${row.actorRole}` : row.decidedBy },
          { id: 'comment', header: 'Comment', cell: (row) => row.note ?? '—' },
        ]}
      />
    </Card>
  )
}
