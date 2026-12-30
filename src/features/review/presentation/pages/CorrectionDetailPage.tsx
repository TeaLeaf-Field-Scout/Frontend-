import { useState } from 'react'
import { useLocation, useParams } from 'react-router'
import {
  Badge,
  Banner,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Modal,
  PageHeader,
  TextAreaField,
} from '@/shared/components'
import { useSafeToast } from '../components/useSafeToast'
import { historyPath, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import type { Correction, ObservationReview } from '../../domain/models'
import { resolveCorrectionRevisions } from '../../domain/correctionRevisions'
import {
  canApplyRevision,
  canApproveCorrection,
  canRejectCorrection,
  canResubmit,
  correctionSteps,
  resubmissionErrors,
} from '../../domain/rules'
import { CorrectionStatusBadge, ReviewStatusBadge } from '../components/badges'
import { CorrectionReadBoundary } from '../components/CorrectionReadBoundary'
import { errorText, formatDateTime } from '../components/format'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { Fields, IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewActions } from '../services/queries'
import { useReviewServices } from '../services/reviewServices'

const unavailable = 'Not recorded'

export function CorrectionDetailPage({ interactive = false }: { interactive?: boolean } = {}) {
  const { correctionId } = useParams()
  const { search } = useLocation()
  const back = { to: reviewPreviewPaths.correctionQueue(search), label: 'Back to correction queue' }

  return (
    <div className={styles.page}>
      <CorrectionReadBoundary id={correctionId} queue={back.to} label="correction details">
        {(correction, related) => (
          <CorrectionDetailContent
            correction={correction}
            related={Boolean(related)}
            search={search}
            back={back}
            interactive={interactive}
          />
        )}
      </CorrectionReadBoundary>
    </div>
  )
}

function CorrectionDetailContent({
  correction,
  related,
  search,
  back,
  interactive,
}: {
  correction: Correction
  related: boolean
  search: string
  back: { to: string; label: string }
  interactive: boolean
}) {
  const { demo } = useReviewServices()
  const actions = useReviewActions()
  const toast = useSafeToast()
  const [applyError, setApplyError] = useState<unknown>(null)
  const [resubmitOpen, setResubmitOpen] = useState(false)
  const [resubmitNote, setResubmitNote] = useState('')
  const [retakePhoto, setRetakePhoto] = useState(true)
  const [resubmitNoteError, setResubmitNoteError] = useState<string | null>(null)
  const [resubmitFailure, setResubmitFailure] = useState<string | null>(null)

  const observation = correction.observation

  async function applyRevision() {
    setApplyError(null)
    try {
      await actions.applyRevision.mutateAsync({ id: correction.id, version: correction.version })
      toast.show({
        tone: 'success',
        title: 'RevisionApplied (simulated)',
        message: `${observation.id} returned to In Review. Demonstration event only.`,
      })
    } catch (error) {
      setApplyError(error)
    }
  }

  function openResubmit() {
    setResubmitNote('Corrected synthetic field note')
    setRetakePhoto(correction.items.includes('Retake a clearer image'))
    setResubmitNoteError(null)
    setResubmitFailure(null)
    setResubmitOpen(true)
  }

  function submitResubmission() {
    const problems = resubmissionErrors({ note: resubmitNote, retakePhoto })
    if (problems.note) {
      setResubmitNoteError(problems.note)
      return
    }
    setResubmitFailure(null)
    actions.resubmit.mutate(
      { id: correction.id, input: { note: resubmitNote, retakePhoto }, version: correction.version },
      {
        onSuccess: (updated) => {
          setResubmitOpen(false)
          toast.show({
            tone: 'success',
            title: `${observation.id} resubmitted`,
            message: `Version ${updated.revision?.number ?? correction.requestedRevision} (${updated.revision?.id ?? 'new revision'}) is waiting for review.`,
          })
        },
        onError: (error) => setResubmitFailure(errorText(error)),
      },
    )
  }

  return (
    <>
      <PageHeader
        title={`Correction ${correction.id}`}
        subtitle={`${observation.estate.name} · ${observation.division.name}`}
        back={back}
        actions={
          <>
            <CorrectionStatusBadge status={correction.status} />
            {interactive && canRejectCorrection(correction.status) && (
              <ButtonLink
                variant="destructiveOutline"
                icon="x"
                to={reviewPreviewPaths.correctionReject(correction.id, search)}
              >
                Reject
              </ButtonLink>
            )}
            {interactive && canApproveCorrection(correction.status) && (
              <ButtonLink icon="check" to={reviewPreviewPaths.correctionApprove(correction.id, search)}>
                Approve
              </ButtonLink>
            )}
            {interactive && correction.status === 'rejected' && (
              <ButtonLink variant="secondary" icon="history" to={historyPath}>
                View decision history
              </ButtonLink>
            )}
          </>
        }
      />
      {interactive && correction.status === 'approved' && (
        <Banner
          tone="info"
          title="Approved — waiting for RevisionApplied"
          action={
            demo && canApplyRevision(correction.status) ? (
              <Button
                variant="secondary"
                onClick={() => void applyRevision()}
                loading={actions.applyRevision.isPending}
              >
                Simulate RevisionApplied event
              </Button>
            ) : undefined
          }
        >
          The review stays Correction Requested until the system reports RevisionApplied.
          {demo ? ' In demonstration mode you can simulate that event; nothing is sent anywhere.' : ''}
        </Banner>
      )}
      {interactive && applyError !== null && (
        <Banner tone="error" title="RevisionApplied failed">
          {errorText(applyError)}
        </Banner>
      )}
      {interactive && demo && canResubmit(correction.status, observation.reviewStatus) && (
        <Banner
          tone="info"
          title="Awaiting field worker resubmission"
          action={
            <Button variant="secondary" icon="refresh" onClick={openResubmit}>
              Simulate: Field Worker resubmits correction
            </Button>
          }
        >
          Demonstration mode: simulate the Capture mobile app submitting version {correction.requestedRevision} while preserving earlier revisions unchanged.
        </Banner>
      )}
      <Card title="Recorded correction history">
        <Fields
          items={correctionSteps(correction)
            .filter(({ detail }) => detail)
            .map(({ label, detail }) => ({ label, value: formatDateTime(detail) }))}
        />
      </Card>
      <div className={styles.split}>
        <Card title="Request">
          <Fields
            items={[
              {
                label: 'Observation',
                value: related
                  ? <IdLink to={reviewPreviewPaths.observation(observation.id)}>{observation.id}</IdLink>
                  : observation.id,
              },
              { label: 'Estate', value: `${observation.estate.name} (${observation.estate.id})` },
              { label: 'Division', value: `${observation.division.name} (${observation.division.id})` },
              { label: 'Observation status', value: <ReviewStatusBadge status={observation.reviewStatus} /> },
              { label: 'Field worker', value: observation.fieldWorker.fullName },
              { label: 'Requested by', value: `${correction.requestedBy.fullName} (${correction.requestedBy.id})` },
              { label: 'Requested', value: formatDateTime(correction.requestedAt) },
              { label: 'Requested revision', value: correction.requestedRevision },
              { label: 'Reason and instructions', value: correction.message || unavailable },
            ]}
          />
          {correction.items.length > 0 && (
            <div className={styles.chips} aria-label="Requested corrections">
              {correction.items.map((item, index) => <Badge key={index} tone="neutral">{item}</Badge>)}
            </div>
          )}
        </Card>
        <Card title="Revision references">
          {related ? (
            <ObservationReadBoundary observationId={observation.id}>
              {(review) => <RevisionReferences correction={correction} review={review} search={search} />}
            </ObservationReadBoundary>
          ) : (
            <p>The related observation record is unavailable.</p>
          )}
          <Fields
            items={[
              { label: 'Review effective revision', value: 'Not available in the preview' },
              { label: 'Recorded applied revision', value: correction.appliedRevision ?? unavailable },
              { label: 'Requested evidence reference', value: correction.evidenceImageId ?? unavailable },
            ]}
          />
        </Card>
      </div>
      {correction.rejection && (
        <Card title="Recorded rejection">
          <Fields
            items={[
              { label: 'Rejected by', value: correction.rejection.by.fullName },
              { label: 'Rejected on', value: formatDateTime(correction.rejection.at) },
              { label: 'Reason', value: correction.rejection.reason },
              { label: 'Message', value: correction.rejection.message || unavailable },
            ]}
          />
        </Card>
      )}
      {interactive && (
        <Modal
          open={resubmitOpen}
          title={`Simulate resubmission of ${observation.id}`}
          description={`Demonstration only. In production the Field Worker corrects the observation in the Capture mobile app. This stores version ${correction.requestedRevision}; earlier revisions are kept unchanged.`}
          dismissible={!actions.resubmit.isPending}
          onClose={() => setResubmitOpen(false)}
          size="medium"
          footer={
            <>
              <Button variant="secondary" disabled={actions.resubmit.isPending} onClick={() => setResubmitOpen(false)}>
                Close
              </Button>
              <Button loading={actions.resubmit.isPending} onClick={submitResubmission}>
                Resubmit version {correction.requestedRevision}
              </Button>
            </>
          }
        >
          <TextAreaField
            label="Corrected field note"
            value={resubmitNote}
            error={resubmitNoteError ?? undefined}
            onChange={(event) => {
              setResubmitNote(event.target.value)
              setResubmitNoteError(null)
            }}
          />
          <Checkbox
            label="Attach a retaken photograph"
            description="The previous photograph stays with the earlier revision."
            checked={retakePhoto}
            onChange={(event) => setRetakePhoto(event.target.checked)}
          />
          {resubmitFailure && <Banner tone="error">{resubmitFailure} Nothing was resubmitted.</Banner>}
        </Modal>
      )}
    </>
  )
}

function RevisionReferences({ correction, review, search }: { correction: Correction; review: ObservationReview; search: string }) {
  const { base, latest, candidate, pair } = resolveCorrectionRevisions(correction, review)
  const matchedCandidate = candidate?.recorded
  const missingReference = 'Unavailable or inconsistent reference'

  return (
    <>
      <Fields items={[
        { label: 'Correction base revision', value: base?.id ?? missingReference },
        { label: 'Latest submitted revision', value: latest?.id ?? missingReference },
        { label: 'Correction candidate revision', value: matchedCandidate?.id
          ?? (correction.revision || correction.status !== 'requested' ? missingReference : unavailable) },
        ...(matchedCandidate ? [{ label: 'Candidate submitted', value: formatDateTime(matchedCandidate.submittedAt) }] : []),
      ]} />
      {matchedCandidate && matchedCandidate.changes.length > 0 && (
        <Fields items={matchedCandidate.changes.map(({ field, after }) => ({ label: field, value: after }))} />
      )}
      {pair && <ButtonLink variant="secondary" to={reviewPreviewPaths.correctionCompare(correction.id, search)}>Compare revisions</ButtonLink>}
    </>
  )
}
