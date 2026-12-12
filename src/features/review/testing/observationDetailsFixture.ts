import { AppError } from '@/shared/api'
import type { ReviewPort } from '../application/ports'
import {
  DECISION_OUTCOME_LABEL,
  REVIEW_STATUS_LABEL,
  type ObservationReview,
  type ReviewEvidence,
  type ReviewHistoryStep,
  type ReviewObservation,
  type ReviewRevision,
} from '../domain/models'
import { dashboardWorkspace } from './dashboardWorkspace'

// Demonstration metadata from Test-web 716e1ca, src/fixtures/seed/capture.ts.
const imageSource: ReviewEvidence['imageSource'] = {
  kind: 'synthetic_illustration',
  attribution: 'Synthetic leaf illustration from the approved TeaLeaf designs; not a photograph',
  license: null,
  sourceUrl: null,
}

const evidenceById: Readonly<Partial<Record<string, ReviewEvidence>>> = {
  'OBS-005': {
    imageId: 'IMG-005',
    altText: 'Synthetic tea leaf evidence placeholder for OBS-005',
    imageSource,
    latitude: 6.980,
    longitude: 80.635,
    receivedAt: '2026-10-06T15:05:00+05:30',
  },
  'OBS-014': {
    imageId: 'IMG-014',
    altText: 'Synthetic tea leaf evidence placeholder for OBS-014',
    imageSource,
    latitude: 7.106,
    longitude: 80.734,
    receivedAt: '2026-10-15T16:05:00+05:30',
  },
}

// Test-web 716e1ca, src/fixtures/seed/{capture,review}.ts.
const originalNotesById: Readonly<Partial<Record<string, Pick<ReviewRevision, 'symptoms' | 'note'>>>> = {
  'OBS-005': {
    symptoms: ['Raised blister-like patches', 'Yellowing or chlorosis'],
    note: 'Synthetic field note for observation OBS-005; not a real diagnosis.',
  },
  'OBS-014': {
    symptoms: ['Brown necrotic patches', 'Irregular leaf spots'],
    note: 'Synthetic field note for observation OBS-014; not a real diagnosis.',
  },
}

// Scoped reviewRecords from Test-web 716e1ca, src/fixtures/seed/review.ts.
// All these records name USR-003. The source claim event has no revision field.
const recordedClaimDates: Readonly<Partial<Record<string, string>>> = {
  'OBS-004': '2026-10-05',
  'OBS-005': '2026-10-06',
  'OBS-006': '2026-10-07',
  'OBS-014': '2026-10-15',
  'OBS-015': '2026-10-16',
  'OBS-023': '2026-10-05',
  'OBS-024': '2026-10-06',
  'OBS-032': '2026-10-14',
  'OBS-033': '2026-10-15',
  'OBS-040': '2026-10-03',
  'OBS-041': '2026-10-04',
  'OBS-042': '2026-10-05',
}

type HistoricalDecision = ReviewRevision['decisions'][number]

// REV-17 observation decisions from Test-web 716e1ca, src/fixtures/seed/review.ts.
// These legacy rows omit revision numbers; the source detail projection associates them with revision 1.
const originalDecisionSeeds = {
  'OBS-040': ['DEC-001', 'flagged', '2026-10-03', null],
  'OBS-041': ['DEC-002', 'correction_requested', '2026-10-04', 'Retake clearer image'],
  'OBS-042': ['DEC-003', 'referred', '2026-10-05', null],
  'OBS-023': ['DEC-004', 'referred', '2026-10-05', null],
  'OBS-004': ['DEC-005', 'flagged', '2026-10-05', null],
  'OBS-024': ['DEC-006', 'flagged', '2026-10-06', null],
  'OBS-005': ['DEC-007', 'correction_requested', '2026-10-06', 'Retake clearer image'],
  'OBS-006': ['DEC-008', 'referred', '2026-10-07T13:00:00+05:30', null],
  'OBS-032': ['DEC-009', 'verified', '2026-10-14', null],
  'OBS-015': ['DEC-010', 'verified', '2026-10-16', null],
} satisfies Record<string, [id: string, outcome: HistoricalDecision['outcome'], decidedAt: string, note: string | null]>

const originalDecisionsById = new Map(Object.entries(originalDecisionSeeds).map(([observationId, seed]) => {
  const [id, outcome, decidedAt, note] = seed
  const decision: HistoricalDecision = {
    id, outcome, decidedAt, note,
    decidedBy: dashboardWorkspace.actor.fullName,
    transition: null,
    actorRole: null,
  }
  return [observationId, decision]
}))

function projectDetail(observation: ReviewObservation): ObservationReview {
  const { id } = observation
  const evidence = evidenceById[id] ?? null
  const originalNotes = originalNotesById[id]
  const originalDecision = originalDecisionsById.get(id)
  const correction = dashboardWorkspace.corrections.find((item) => item.observation.id === id)
  const referral = dashboardWorkspace.referrals.find((item) => item.observation.id === id)
  const diagnosis = referral?.diagnosis
  const submittedCorrection = correction?.revision
  const original: ReviewRevision = {
    id: `${id.replace('OBS-', 'OBSR-')}-1`,
    observationId: id,
    number: 1,
    submittedAt: evidence?.receivedAt ?? observation.capturedAt,
    submittedBy: observation.fieldWorker,
    correctionId: null,
    estate: `${observation.estate.name} (${observation.estate.id})`,
    division: `${observation.division.name} (${observation.division.id})`,
    gps: evidence
      ? `${evidence.latitude.toFixed(3)}, ${evidence.longitude.toFixed(3)} · ±${observation.gpsAccuracyM} m`
      : `Coordinates not provided · ±${observation.gpsAccuracyM} m`,
    suspectedDisease: `${observation.suspectedDisease.name} (${observation.suspectedDisease.id})`,
    symptoms: originalNotes?.symptoms ?? [],
    note: originalNotes?.note ?? null,
    photo: evidence ? { imageId: evidence.imageId, altText: `${evidence.altText}, revision 1` } : null,
    statusLabel: submittedCorrection && originalDecision
      ? DECISION_OUTCOME_LABEL[originalDecision.outcome]
      : REVIEW_STATUS_LABEL[observation.reviewStatus],
    decisions: originalDecision ? [originalDecision] : [],
  }
  const revisions = [original]
  const history: ReviewHistoryStep[] = [
    { id: 'submitted', title: 'Submitted', at: observation.capturedAt.slice(0, 10), by: null, detail: 'received from mobile', state: 'done' },
  ]

  const claimedAt = recordedClaimDates[id]
  if (claimedAt) {
    history.push({ id: 'claimed', title: 'Claimed for review', at: claimedAt, by: dashboardWorkspace.actor.fullName, detail: null, state: 'done' })
  }
  if (originalDecision) {
    history.push({
      id: originalDecision.id,
      title: DECISION_OUTCOME_LABEL[originalDecision.outcome],
      at: originalDecision.decidedAt,
      by: originalDecision.decidedBy,
      detail: `Revision ${original.number} · ${original.id}`,
      state: 'done',
    })
  }

  // OBS-005's committed corrected submission changes only the field note and reuses IMG-005.
  // These are submitted snapshots; neither a snapshot's position nor its status establishes eligibility.
  const submittedNote = submittedCorrection?.changes.find(({ field }) => field === 'Field notes')?.after ?? original.note
  if (correction && submittedCorrection) {
    revisions.push({
      ...structuredClone(original),
      id: submittedCorrection.id,
      number: submittedCorrection.number,
      submittedAt: submittedCorrection.submittedAt,
      correctionId: correction.id,
      note: submittedNote,
      photo: evidence ? { imageId: evidence.imageId, altText: `${evidence.altText}, revision ${submittedCorrection.number}` } : null,
      statusLabel: REVIEW_STATUS_LABEL[observation.reviewStatus],
      decisions: [],
    })
    history.push({
      id: submittedCorrection.id,
      title: `Version ${submittedCorrection.number} resubmitted`,
      at: submittedCorrection.submittedAt,
      by: observation.fieldWorker.fullName,
      detail: `${submittedCorrection.id} · received from mobile`,
      state: 'done',
    })
  }

  // The source also derives a pending-decision step from status. It is not recorded
  // history and is deferred to the Observation Details UI.
  return {
    observation,
    reviewId: id.replace('OBS-', 'REV-'),
    version: 1,
    evidence,
    symptoms: original.symptoms,
    fieldNote: submittedNote,
    history,
    nextRevisionNumber: observation.revisionNumber + 1,
    correctionId: correction?.id ?? null,
    referralId: referral?.id ?? null,
    referral: referral ? { id: referral.id, caseId: referral.caseId, expert: referral.expert.fullName } : null,
    experts: [],
    revisions,
    requests: correction ? [{
      correctionId: correction.id,
      onRevision: correction.requestedRevision - 1,
      requestedRevision: correction.requestedRevision,
      requestedBy: correction.requestedBy.fullName,
      requestedAt: correction.requestedAt,
      items: correction.items,
      message: correction.message,
      status: correction.status,
      version: correction.version,
    }] : [],
    expertDecision: referral?.diagnosis ? {
      referralId: referral.id,
      caseId: referral.caseId,
      expert: referral.expert.fullName,
      disease: `${referral.diagnosis.disease.name} (${referral.diagnosis.disease.id})`,
      statement: referral.diagnosis.statement,
      decidedAt: referral.diagnosis.at,
    } : null,
    expertDiagnosis: diagnosis && referral ? {
      caseId: referral.caseId,
      referralId: referral.id,
      observationId: id,
      estate: { id: observation.estate.id, name: observation.estate.name },
      division: { id: observation.division.id, name: observation.division.name },
      expert: referral.expert.fullName,
      diagnosedAt: diagnosis.at,
      caseStatus: 'Diagnosed',
      closedAt: null,
      disease: diagnosis.disease,
      catalogVersion: null,
      symptomsConfirmed: '',
      severity: null,
      clinicalFindings: diagnosis.statement,
      reasoning: '',
      recommendedAction: '',
      followUpDescription: '',
      monitoringWindow: '',
      inspectionFocus: '',
    } : null,
    catalog: [],
    divisionQuarantine: null,
  }
}

const detailsById = new Map(dashboardWorkspace.observations.map((observation) => [observation.id, projectDetail(observation)]))

export const getObservationReviewFixture: ReviewPort['getObservationReview'] = async (observationId, signal) => {
  signal?.throwIfAborted()
  const detail = detailsById.get(observationId)
  if (!detail) throw new AppError('not_found', 'This observation is unavailable in the Review development preview.')
  return structuredClone(detail)
}
