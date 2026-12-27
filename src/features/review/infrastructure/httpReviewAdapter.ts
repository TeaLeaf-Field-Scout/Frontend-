import { z } from 'zod'
import { contractPending, newIdempotencyKey, type HttpClient } from '@/shared/api'
import type { DecisionResult, ReviewPort } from '../application/ports'
import type { DecisionMeta, FlagInput, ReviewStatus, VerifyInput } from '../domain/models'

const verifiedBackendStatuses = ['submitted', 'in_review', 'verified', 'flagged', 'correction_requested'] as const

const reviewTransitionResponseSchema = z.object({
  review_id: z.string().uuid(),
  action: z.enum(['claim', 'verify', 'flag', 'requestCorrection', 'reopen', 'RevisionApplied', 'CorrectionRejected', 'CorrectionCancelled']),
  from_status: z.enum(verifiedBackendStatuses),
  to_status: z.enum(verifiedBackendStatuses),
  version: z.number().int().positive(),
  occurred_at: z.string(),
  actor_id: z.string().optional(),
  reason: z.string().optional(),
  event_id: z.string().optional(),
})

export type VerifiedReviewTransitionResponse = z.infer<typeof reviewTransitionResponseSchema>

export interface VerifiedHttpReviewCommandClient {
  claim(reviewId: string, expectedVersion: number, idempotencyKey?: string): Promise<VerifiedReviewTransitionResponse>
  verify(reviewId: string, input: VerifyInput, meta: DecisionMeta): Promise<VerifiedReviewTransitionResponse>
  flag(reviewId: string, input: Pick<FlagInput, 'explanation'>, meta: DecisionMeta): Promise<VerifiedReviewTransitionResponse>
}

/**
 * Verified HTTP command client for the live Review Service endpoints (`/v1/reviews/:id/claim`, `/verify`, `/flag`).
 * Uses only verified request/response fields (`expected_version`, optional/required `reason`, `Idempotency-Key`).
 */
export function createVerifiedHttpReviewCommands(http: HttpClient, routePrefix = '/v1/reviews'): VerifiedHttpReviewCommandClient {
  return {
    claim(reviewId, expectedVersion, idempotencyKey = newIdempotencyKey()) {
      return http.post(
        `${routePrefix}/${encodeURIComponent(reviewId)}/claim`,
        { expected_version: expectedVersion },
        reviewTransitionResponseSchema,
        { idempotencyKey },
      )
    },
    verify(reviewId, input, meta) {
      const reason = input.note.trim()
      return http.post(
        `${routePrefix}/${encodeURIComponent(reviewId)}/verify`,
        reason ? { expected_version: meta.expectedVersion, reason } : { expected_version: meta.expectedVersion },
        reviewTransitionResponseSchema,
        { idempotencyKey: meta.idempotencyKey },
      )
    },
    flag(reviewId, input, meta) {
      return http.post(
        `${routePrefix}/${encodeURIComponent(reviewId)}/flag`,
        { expected_version: meta.expectedVersion, reason: input.explanation.trim() },
        reviewTransitionResponseSchema,
        { idempotencyKey: meta.idempotencyKey },
      )
    },
  }
}

export interface HttpReviewAdapterOptions {
  routePrefix?: string
  /** Optional resolver mapping an observation ID to its canonical backend UUID `review_id`. */
  resolveReviewId?: (observationId: string) => string | undefined
}

function toDecisionResult(observationId: string, response: VerifiedReviewTransitionResponse): DecisionResult {
  const outcome = response.to_status === 'verified' ? 'verified' : 'flagged'
  const type = outcome === 'verified' ? 'verification' : 'flag'
  return {
    decision: {
      id: `${response.review_id}-v${response.version}`,
      type,
      outcome,
      recordId: response.review_id,
      targetId: observationId,
      decidedBy: { id: response.actor_id ?? 'unknown', fullName: response.actor_id ?? 'Supervisor' },
      decidedAt: response.occurred_at,
      note: response.reason ?? null,
      revision: null,
      divisionId: null,
      transition: { from: response.from_status as ReviewStatus, to: response.to_status as ReviewStatus },
      actorRole: 'SUPERVISOR',
    },
  }
}

/**
 * Live API-mode Review adapter.
 * Uses verified `/v1/reviews/:id/{verify,flag}` endpoints only when a canonical UUID `review_id`
 * mapping is available, and fails closed with `contract_pending` for all unapproved or composite
 * cross-service contracts (Complete Review / End Process, Referrals, Corrections, Division Operational
 * Quarantine, Quarantine Assignments, and Capture-enriched workspace/detail views).
 */
export function createHttpReviewAdapter(http: HttpClient, options: HttpReviewAdapterOptions = {}): ReviewPort {
  const commands = createVerifiedHttpReviewCommands(http, options.routePrefix)
  return {
    async getWorkspace() { return contractPending('review.workspace.get') },
    async getObservationReview() { return contractPending('review.observations.get') },
    async claim() { return contractPending('review.observations.claim') },
    async verify(observationId, input, meta) {
      const reviewId = options.resolveReviewId?.(observationId)
      if (!reviewId) return contractPending('review.observations.verify')
      const response = await commands.verify(reviewId, input, meta)
      return toDecisionResult(observationId, response)
    },
    async flag(observationId, input, meta) {
      const reviewId = options.resolveReviewId?.(observationId)
      if (!reviewId) return contractPending('review.observations.flag')
      const response = await commands.flag(reviewId, input, meta)
      return toDecisionResult(observationId, response)
    },
    async requestCorrection() { return contractPending('review.observations.requestCorrection') },
    async refer() { return contractPending('review.observations.refer') },
    async approveCorrection() { return contractPending('review.corrections.approve') },
    async rejectCorrection() { return contractPending('review.corrections.reject') },
    async recordExpertDiagnosis() { return contractPending('review.observations.expertDiagnosis.record') },
    async closeExpertCase() { return contractPending('review.observations.expertDiagnosis.close') },
    async quarantineDivision() { return contractPending('review.observations.divisionQuarantine.apply') },
    async releaseDivisionQuarantine() { return contractPending('review.divisionQuarantines.release') },
    async endProcess() { return contractPending('review.observations.endProcess') },
    async exportList() { return contractPending('review.exports.create') },
    async simulateRevisionApplied() { return contractPending('review.corrections.revisionApplied.fixtureOnly') },
    async simulateResubmission() { return contractPending('capture.observations.resubmitRevision.fixtureOnly') },
    async getQuarantineAssignmentOptions() { return contractPending('review.divisionQuarantines.assignments.options') },
    async createQuarantineAssignments() { return contractPending('review.divisionQuarantines.assignments.create') },
    async getCreatedQuarantineAssignments() { return contractPending('review.divisionQuarantines.assignments.list') },
    async updateQuarantineAssignment() { return contractPending('review.divisionQuarantines.assignments.update') },
    async removeQuarantineAssignment() { return contractPending('review.divisionQuarantines.assignments.cancel') },
    async getFieldworkAssignmentState() { return contractPending('capture.assignments.list') },
    async updateFieldworkAssignment() { return contractPending('capture.assignments.edit') },
    async removeFieldworkAssignment() { return contractPending('capture.assignments.cancel') },
  }
}
