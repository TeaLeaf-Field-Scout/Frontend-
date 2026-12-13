import type { ObservationReview, ReviewObservation, ReviewRevision } from './models'

export function matchesEvidenceObservation(recorded: ReviewObservation, reviewed: ReviewObservation) {
  return recorded.id === reviewed.id && recorded.estate.id === reviewed.estate?.id
    && recorded.division.id === reviewed.division?.id
}

export function resolveEvidenceRevision({ observation, revisions }: ObservationReview, id: string) {
  if (!revisions.every((revision) => typeof revision?.id === 'string' && !!revision.id.trim()
    && revision.observationId === observation.id)
    || new Set(revisions.map((revision) => revision.id)).size !== revisions.length) return undefined
  const revision = revisions.find((revision) => revision.id === id)
  if (!revision || !Number.isSafeInteger(revision.number) || revision.number < 1
    || revisions.some((other) => other !== revision && other.number === revision.number)) return undefined
  return revision
}

export function revisionEvidence(revision: ReviewRevision, evidence: ObservationReview['evidence']) {
  const photo = revision.photo
  if (typeof photo?.imageId !== 'string' || !photo.imageId.trim() || typeof photo.altText !== 'string') return null
  return { imageId: photo.imageId, altText: photo.altText, imageSource: evidence?.imageId === photo.imageId ? evidence.imageSource : undefined }
}
