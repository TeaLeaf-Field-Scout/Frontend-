import { useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { EvidenceImage } from '@/features/capture'
import { newIdempotencyKey } from '@/shared/api'
import {
  Badge,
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
import { observationNavigationState } from '../../dev/observationQueueNavigation'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { FLAG_CATEGORIES, FLAG_REASONS, defaultFlagCategory } from '../../domain/checklist'
import { CORRECTION_ITEMS, type ObservationReview, type ReviewRevision, type ReviewStatus } from '../../domain/models'
import {
  RESULTING_STATUS,
  canDecide,
  correctionRequestErrors,
  flagErrors,
  isObservationArchived,
  referralErrors,
  verifyErrors,
  type FieldErrors,
  type ObservationDecision,
} from '../../domain/rules'
import { ReviewStatusBadge } from '../components/badges'
import { errorText, formatDate, isConflict } from '../components/format'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { FieldError, Fields } from '../components/parts'
import styles from '../components/review.module.css'
import { reviewKeys, useReviewActions } from '../services/queries'

export type ObservationDecisionKind = 'verify' | 'flag' | 'request-correction' | 'refer'

const DECISION_OF: Record<ObservationDecisionKind, ObservationDecision> = {
  verify: 'verify',
  flag: 'flag',
  'request-correction': 'requestCorrection',
  refer: 'refer',
}

const TITLES: Record<ObservationDecisionKind, string> = {
  verify: 'Verify Observation',
  flag: 'Flag Observation',
  'request-correction': 'Request Correction',
  refer: 'Refer to Expert',
}

function resolveValidLatestRevision(review: ObservationReview): ReviewRevision | undefined {
  const { observation: o, revisions } = review
  const validRevisionIds =
    revisions.every((revision) => revision.id?.trim() && revision.observationId === o.id) &&
    new Set(revisions.map(({ id }) => id)).size === revisions.length
  const matching = revisions.find(({ number }) => number === o.revisionNumber)
  return validRevisionIds &&
    Number.isSafeInteger(o.revisionNumber) &&
    o.revisionNumber > 0 &&
    !revisions.some((revision) => revision !== matching && revision.number === o.revisionNumber)
    ? matching
    : undefined
}

/** REV-04 Verify, REV-05 Flag, REV-06 Request Correction, REV-12 Refer to Expert. */
export function ObservationDecisionPage({ kind }: { kind: ObservationDecisionKind }) {
  const { observationId } = useParams()
  const { search, state } = useLocation()
  const queryClient = useQueryClient()
  const origin = observationNavigationState(state)

  return (
    <ObservationReadBoundary observationId={observationId}>
      {(review) => {
        const latest = resolveValidLatestRevision(review)
        const backPath = reviewPreviewPaths.observation(review.observation.id, search)
        const archived = isObservationArchived(review.observation)
        const eligible =
          latest !== undefined &&
          !archived &&
          canDecide(review.observation.reviewStatus, DECISION_OF[kind])

        return eligible ? (
          <DecisionForm
            key={`${review.observation.id}-${review.version}`}
            kind={kind}
            review={review}
            latestRevision={latest}
            backPath={backPath}
            navigationState={origin}
            onRefresh={() => void queryClient.invalidateQueries({ queryKey: reviewKeys.observation(review.observation.id) })}
          />
        ) : (
          <div className={styles.page}>
            <PageHeader
              back={{ to: backPath, label: 'Back to review', state: origin }}
              title={TITLES[kind]}
              subtitle={review.observation.id}
            />
            <EmptyState
              title="No decision can be recorded"
              message={
                archived ? (
                  <>{review.observation.id} is archived in Observation History and is strictly read-only.</>
                ) : (
                  <>
                    {review.observation.id} is <ReviewStatusBadge status={review.observation.reviewStatus} />. {TITLES[kind]} is not available for an observation with this status.
                  </>
                )
              }
              icon="info"
              action={
                <ButtonLink variant="secondary" to={backPath} state={origin}>
                  Back to review
                </ButtonLink>
              }
            />
          </div>
        )
      }}
    </ObservationReadBoundary>
  )
}

function DecisionForm({
  kind,
  review,
  latestRevision,
  backPath,
  navigationState,
  onRefresh,
}: {
  kind: ObservationDecisionKind
  review: ObservationReview
  latestRevision: ReviewRevision
  backPath: string
  navigationState: unknown
  onRefresh: () => void
}) {
  const o = review.observation
  const navigate = useNavigate()
  const toast = useSafeToast()
  const actions = useReviewActions()
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<unknown>(null)

  const [note, setNote] = useState('')
  const [reason, setReason] = useState<string>(FLAG_REASONS[0])
  const [category, setCategory] = useState<string>(() => defaultFlagCategory(FLAG_REASONS[0]))
  const [explanation, setExplanation] = useState('')
  const [notify, setNotify] = useState(true)
  const [items, setItems] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [expertId, setExpertId] = useState(review.experts.length === 1 ? review.experts[0].id : '')

  const meta = { expectedVersion: review.version, idempotencyKey }
  const pending =
    actions.verify.isPending ||
    actions.flag.isPending ||
    actions.requestCorrection.isPending ||
    actions.refer.isPending
  const expert = review.experts.find((item) => item.id === expertId)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    const found =
      kind === 'verify'
        ? verifyErrors({ note })
        : kind === 'flag'
          ? flagErrors({ reason, category, explanation, notifyFieldWorker: notify })
          : kind === 'request-correction'
            ? correctionRequestErrors({ items, message })
            : referralErrors({ expertId, note })
    setErrors(found)
    if (Object.keys(found).length > 0) return

    try {
      if (kind === 'verify') {
        await actions.verify.mutateAsync({ id: o.id, input: { note }, meta })
        toast.show({
          tone: 'success',
          title: `${o.id} verified`,
          message: 'The decision was added to the decision history.',
        })
        navigate(backPath, { state: navigationState })
      } else if (kind === 'flag') {
        await actions.flag.mutateAsync({
          id: o.id,
          input: { reason, category, explanation, notifyFieldWorker: notify },
          meta,
        })
        toast.show({
          tone: 'success',
          title: `${o.id} flagged`,
          message: 'The original evidence is unchanged.',
        })
        navigate(backPath, { state: navigationState })
      } else if (kind === 'request-correction') {
        const result = await actions.requestCorrection.mutateAsync({
          id: o.id,
          input: { items, message },
          meta,
        })
        toast.show({
          tone: 'success',
          title: `Correction ${result.correction?.id ?? ''} requested`,
          message: 'Status: requested. The field worker submits the revision.',
        })
        navigate(result.correction ? reviewPreviewPaths.correction(result.correction.id) : backPath)
      } else {
        const result = await actions.refer.mutateAsync({
          id: o.id,
          input: { expertId, note },
          meta,
        })
        toast.show({
          tone: 'success',
          title: `${o.id} referred to expert`,
          message: `Referral ${result.referral?.id ?? ''} created with Pending case link.`,
        })
        navigate(
          result.referral
            ? reviewPreviewPaths.referrals(`?sent=${encodeURIComponent(result.referral.id)}`)
            : reviewPreviewPaths.referrals(),
        )
      }
    } catch (error) {
      setFailure(error)
    }
  }

  const resulting: ReviewStatus =
    kind === 'verify'
      ? RESULTING_STATUS.verify
      : kind === 'flag'
        ? RESULTING_STATUS.flag
        : kind === 'request-correction'
          ? RESULTING_STATUS.requestCorrection
          : RESULTING_STATUS.refer

  const subtitle =
    kind === 'verify'
      ? `${o.id} · ${o.division.name} (${o.division.id})`
      : kind === 'refer'
        ? `${o.id} · ${o.suspectedDisease.name} suspected · ${o.division.name} (${o.division.id})`
        : `${o.id} · ${o.division.name} (${o.division.id}) · ${o.fieldWorker.fullName}`

  const confirmLabel =
    kind === 'verify'
      ? 'Confirm verification'
      : kind === 'flag'
        ? 'Flag observation'
        : kind === 'request-correction'
          ? 'Send correction request'
          : 'Send referral'

  const failureBanner = failure ? (
    isConflict(failure) ? (
      <Banner
        tone="warning"
        title="This record changed"
        action={
          <Button variant="secondary" icon="refresh" onClick={onRefresh}>
            Refresh record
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
  ) : null

  const resultingLine = (
    <p className={styles.resulting}>
      Resulting status: <ReviewStatusBadge status={resulting} />
      {kind === 'refer' && <Badge tone="warning">Pending case link</Badge>}
    </p>
  )

  const photo = latestRevision.photo
  const assetSource = review.evidence?.imageId === photo?.imageId ? review.evidence?.imageSource : undefined

  let summary: ReactNode
  let form: ReactNode

  if (kind === 'verify' || kind === 'flag') {
    summary = (
      <Card title="Evidence summary">
        <EvidenceImage evidence={photo && { ...photo, imageSource: assetSource }} />
        <div className={styles.evidenceMeta}>
          <Fields
            items={
              kind === 'verify'
                ? [
                    { label: 'Observation', value: o.id },
                    { label: 'Suspected disease', value: o.suspectedDisease.name },
                    { label: 'GPS accuracy', value: `±${o.gpsAccuracyM} m` },
                    { label: 'Review version', value: review.version },
                  ]
                : [
                    { label: 'Observation', value: o.id },
                    { label: 'Captured', value: formatDate(o.capturedAt) },
                    { label: 'Suspected disease', value: o.suspectedDisease.name },
                    { label: 'Current status', value: <ReviewStatusBadge status={o.reviewStatus} /> },
                  ]
            }
          />
        </div>
      </Card>
    )
  }

  if (kind === 'verify') {
    form = (
      <Card title="Verification">
        <div className={styles.form}>
          {review.expertDecision && (
            <Fields
              items={[
                { label: 'Expert decision', value: `${review.expertDecision.disease} · ${review.expertDecision.expert}` },
                { label: 'Expert explanation', value: review.expertDecision.statement },
              ]}
            />
          )}
          <TextAreaField
            label="Verification note (optional)"
            placeholder="Add a short note for the decision history"
            rows={4}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {resultingLine}
        </div>
      </Card>
    )
  } else if (kind === 'flag') {
    form = (
      <Card title="Flag details">
        <div className={styles.form}>
          <SelectField
            label="Reason"
            required
            options={FLAG_REASONS.map((value) => ({ value, label: value }))}
            value={reason}
            onChange={(event) => {
              const nextReason = event.target.value
              setReason(nextReason)
              setCategory(defaultFlagCategory(nextReason))
              setErrors((c) => ({ ...c, reason: '', category: '' }))
            }}
            error={errors.reason || undefined}
          />
          <SelectField
            label="Concern category"
            options={FLAG_CATEGORIES.map((value) => ({ value, label: value }))}
            value={category}
            onChange={(event) => {
              setCategory(event.target.value)
              setErrors((c) => ({ ...c, category: '' }))
            }}
            error={errors.category || undefined}
          />
          <Fields items={[{ label: 'Review version', value: review.version }]} />
          <TextAreaField
            label="Explanation"
            required
            placeholder="Explain what needs follow up"
            rows={4}
            value={explanation}
            onChange={(event) => {
              setExplanation(event.target.value)
              setErrors((c) => ({ ...c, explanation: '' }))
            }}
            error={errors.explanation || undefined}
          />
          <Checkbox
            label={`Notify field worker (${o.fieldWorker.fullName})`}
            checked={notify}
            onChange={(event) => setNotify(event.target.checked)}
          />
          {resultingLine}
        </div>
      </Card>
    )
  } else if (kind === 'request-correction') {
    summary = (
      <Card title="Request summary">
        <Fields
          items={[
            { label: 'Observation', value: o.id },
            { label: 'Requested revision number', value: review.nextRevisionNumber },
            { label: 'Requested by', value: 'You (recorded on submission)' },
          ]}
        />
      </Card>
    )
    form = (
      <Card title="Correction request">
        <div className={styles.form}>
          <fieldset className={styles.fieldset} aria-describedby={errors.items ? 'items-error' : undefined}>
            <legend>What should the field worker correct?</legend>
            {CORRECTION_ITEMS.map((item) => (
              <Checkbox
                key={item}
                label={item}
                checked={items.includes(item)}
                onChange={(event) => {
                  setItems((list) => (event.target.checked ? [...list, item] : list.filter((value) => value !== item)))
                  setErrors((c) => ({ ...c, items: '' }))
                }}
              />
            ))}
            <FieldError id="items-error" message={errors.items || undefined} />
          </fieldset>
          <TextAreaField
            label="Message to field worker"
            required
            placeholder="Please retake a clearer image and confirm symptom details."
            rows={4}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value)
              setErrors((c) => ({ ...c, message: '' }))
            }}
            error={errors.message || undefined}
          />
          {resultingLine}
        </div>
      </Card>
    )
  } else {
    summary = (
      <Card title="Evidence shared with the expert">
        <ul className={styles.note}>
          <li>Submitted image{photo ? ` (${photo.imageId})` : ''}</li>
          <li>GPS provenance and capture metadata</li>
          <li>Field note and suspected disease</li>
        </ul>
      </Card>
    )
    form = (
      <Card title="Referral details">
        <div className={styles.form}>
          {review.experts.length === 0 ? (
            <Banner tone="warning" title="No disease expert covers this estate">
              A referral cannot be sent until an active Disease Expert is assigned to {o.estate.id}.
            </Banner>
          ) : (
            <SelectField
              label="Disease expert"
              required
              placeholder="Select a disease expert"
              options={review.experts.map((item) => ({
                value: item.id,
                label: `${item.fullName} · ${item.estateIds.join(', ')}`,
              }))}
              value={expertId}
              onChange={(event) => {
                setExpertId(event.target.value)
                setErrors((c) => ({ ...c, expertId: '' }))
              }}
              error={errors.expertId || undefined}
            />
          )}
          {expert && (
            <Fields
              items={[
                { label: 'Selected expert', value: `${expert.fullName} · ${expert.id} · Disease expert` },
                { label: 'Estates in scope', value: expert.estateIds.join(', ') },
                { label: 'Awaiting diagnosis', value: expert.awaitingCaseIds.join(', ') || 'None' },
              ]}
            />
          )}
          <TextAreaField
            label="Referral note"
            required
            placeholder="Describe why expert confirmation is needed"
            rows={4}
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              setErrors((c) => ({ ...c, note: '' }))
            }}
            error={errors.note || undefined}
          />
          {resultingLine}
        </div>
      </Card>
    )
  }

  return (
    <form className={styles.page} onSubmit={submit} noValidate aria-label={TITLES[kind]}>
      <PageHeader
        back={{ to: backPath, label: 'Back to review', state: navigationState }}
        title={TITLES[kind]}
        subtitle={subtitle}
        actions={
          <>
            <ButtonLink variant="secondary" to={backPath} state={navigationState}>
              Cancel
            </ButtonLink>
            <Button
              type="submit"
              variant={kind === 'flag' ? 'destructive' : 'primary'}
              icon={kind === 'refer' ? 'send' : kind === 'flag' ? 'flag' : 'check'}
              loading={pending}
              disabled={kind === 'refer' && review.experts.length === 0}
            >
              {confirmLabel}
            </Button>
          </>
        }
      />
      {failureBanner}
      <div className={styles.decisionGrid}>
        {summary}
        <div className={styles.stack}>{form}</div>
      </div>
    </form>
  )
}
