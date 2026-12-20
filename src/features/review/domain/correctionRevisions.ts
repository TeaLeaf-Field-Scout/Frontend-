import { orderSubmissions, submissionTime } from '@/features/capture'
import type { Correction, ObservationReview } from './models'
import { matchesEvidenceObservation } from './observationEvidence'

export function resolveCorrectionRevisions(correction: Correction, review: ObservationReview) {
  const requests = review.requests.filter(({ correctionId }) => correctionId === correction.id)
  const request = requests.length === 1 && requests[0].requestedRevision === correction.requestedRevision ? requests[0] : undefined
  const { revisions } = review
  const validRevisions = matchesEvidenceObservation(correction.observation, review.observation)
    && revisions.every((revision) => typeof revision?.id === 'string' && !!revision.id.trim()
      && revision.observationId === correction.observation.id)
    && new Set(revisions.map(({ id }) => id)).size === revisions.length

  function byNumber(number: number | undefined) {
    if (!validRevisions || number === undefined || !Number.isSafeInteger(number) || number < 1) return undefined
    const matches = revisions.filter((revision) => revision.number === number)
    return matches.length === 1 ? matches[0] : undefined
  }

  const base = request && request.onRevision < request.requestedRevision ? byNumber(request.onRevision) : undefined
  const latest = byNumber(review.observation.revisionNumber)
  const recorded = correction.revision
  const snapshot = request && recorded?.number === request.requestedRevision ? byNumber(recorded.number) : undefined
  const candidate = snapshot && snapshot.id === recorded?.id && snapshot.correctionId === correction.id
    && snapshot.submittedAt === recorded.submittedAt && snapshot.id !== base?.id
    ? { snapshot, recorded }
    : undefined
  const pair = base && candidate
    && [base, candidate.snapshot].every(({ submittedAt }) => Number.isFinite(submissionTime(submittedAt)))
    && orderSubmissions([base, candidate.snapshot])?.[0]?.id === base.id
    ? { base, candidate: candidate.snapshot }
    : undefined
  return { base, latest, candidate, pair }
}
