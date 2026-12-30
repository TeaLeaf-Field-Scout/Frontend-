import { AppError } from '@/shared/api'
import type { Clock } from '@/shared/utilities/clock'
import type { DecisionResult, ReviewPort } from '../application/ports'
import {
  REVIEW_STATUS_LABEL,
  WORKFLOW_TARGET_LABEL,
  type AssignmentHistoryActivityEntry,
  type CatalogDisease,
  type Correction,
  type CreatedQuarantineAssignment,
  type DecisionMeta,
  type DecisionOutcome,
  type DecisionTransition,
  type DivisionOperationalStatus,
  type DivisionQuarantine,
  type ExpertOption,
  type FieldworkAssignmentState,
  type ObservationReview,
  type QuarantineWorkerOption,
  type Referral,
  type ReviewDecision,
  type ReviewObservation,
  type ReviewRevision,
  type ReviewStatus,
  type ReviewWorkspace,
} from '../domain/models'
import {
  RESULTING_STATUS,
  assignmentPreWorkLock,
  canApplyRevision,
  canApproveCorrection,
  canDecide,
  canEndProcess,
  canRecordDiagnosis,
  canRejectCorrection,
  canResubmit,
  canStartReview,
  fieldworkAssignmentUpdateErrors,
  formatFlagDecisionNote,
  isObservationArchived,
  quarantineAssignmentErrors,
  quarantineAssignmentUpdateErrors,
  removeAssignmentErrors,
  scopedDivisionOperations,
  scopedWorkspaceObservation,
  type ObservationDecision,
} from '../domain/rules'
import { assignmentWorkspace } from '../assignment/dev/assignmentPreviewWorkspace'
import { assignmentDraftOptionData } from '../assignment/dev/assignmentDraftPreviewOptions'
import { pairKey } from '../assignment/presentation/assignmentListModel'
import { scopedAssignmentIdentityIndex } from '../assignment/presentation/assignmentReadModel'
import { linkedCaseId } from '../presentation/components/format'
import { dashboardWorkspace } from '../testing/dashboardWorkspace'
import { getObservationReviewFixture } from '../testing/observationDetailsFixture'

export interface FixtureActor {
  id: string
  fullName: string
  role: 'SUPERVISOR' | 'ADMINISTRATOR' | 'DISEASE_EXPERT' | 'FIELD_WORKER' | 'REPORTING_USER'
  status: 'active' | 'inactive'
  /** Explicit estate scope override; defaults to the estates present in the Supervisor's workspace. */
  estateIds?: readonly string[]
}

export const DEFAULT_SUPERVISOR_ACTOR: FixtureActor = {
  id: 'USR-003',
  fullName: 'Malini Fernando',
  role: 'SUPERVISOR',
  status: 'active',
}

interface SeedExpert {
  id: string
  fullName: string
  status: 'active' | 'inactive'
  estateIds: readonly string[]
  baseAwaitingCaseIds: readonly string[]
}

const SEED_EXPERTS: readonly SeedExpert[] = [
  {
    id: 'USR-005',
    fullName: 'Dr Tara Wijesinghe',
    status: 'active',
    estateIds: ['EST-001', 'EST-002'],
    baseAwaitingCaseIds: ['CASE-011', 'CASE-047'],
  },
  {
    id: 'USR-006',
    fullName: 'Dr Sahan Amarasinghe',
    status: 'active',
    estateIds: ['EST-003'],
    baseAwaitingCaseIds: [],
  },
]

const SEED_CATALOG: readonly CatalogDisease[] = [
  { id: 'DIS-001', name: 'Blister blight', catalogVersion: 2 },
  { id: 'DIS-002', name: 'Grey blight', catalogVersion: 2 },
  { id: 'DIS-003', name: 'Brown blight', catalogVersion: 2 },
  { id: 'DIS-004', name: 'Algal leaf spot', catalogVersion: 2 },
]

interface SeedWorker {
  id: string
  fullName: string
  divisionIds: readonly string[]
  initialActiveAssignment?: { id: string; divisionId: string; title: string; status: 'assigned' | 'in_progress' }
}

const SEED_WORKERS: readonly SeedWorker[] = [
  {
    id: 'USR-009',
    fullName: 'Hiruni Nadeesha',
    divisionIds: ['DIV-004', 'DIV-005'],
    initialActiveAssignment: { id: 'ASG-003', divisionId: 'DIV-005', title: 'Survey East Hills terrace 3', status: 'in_progress' },
  },
  {
    id: 'USR-010',
    fullName: 'Ravindu Kumara',
    divisionIds: ['DIV-006'],
    initialActiveAssignment: { id: 'ASG-002', divisionId: 'DIV-006', title: 'Re-photograph flagged West Terrace area', status: 'assigned' },
  },
  { id: 'USR-014', fullName: 'Kasun Perera', divisionIds: ['DIV-004', 'DIV-005'] },
  { id: 'USR-015', fullName: 'Nethmi Silva', divisionIds: ['DIV-005'] },
  { id: 'USR-016', fullName: 'Tharindu Jayasuriya', divisionIds: ['DIV-005', 'DIV-006'] },
]

export interface FixtureReviewAdapterOptions {
  clock: Clock
  actor?: () => FixtureActor | null
  readBaseWorkspace?: () => ReviewWorkspace
  readBaseDetail?: ReviewPort['getObservationReview']
}

function localIso(date: Date): string {
  const local = new Date(date.getTime() + 5.5 * 3600 * 1000)
  return `${local.toISOString().slice(0, 19)}+05:30`
}

function nextId(ids: readonly string[], prefix: string): string {
  const max = Math.max(
    0,
    ...ids
      .filter((id) => id.startsWith(prefix))
      .map((id) => Number.parseInt(id.slice(prefix.length), 10) || 0),
  )
  return `${prefix}${String(max + 1).padStart(3, '0')}`
}

function decisionTitle(outcome: DecisionOutcome): string {
  const titles: Record<DecisionOutcome, string> = {
    verified: 'Verified',
    flagged: 'Flagged',
    correction_requested: 'Correction requested',
    correction_approved: 'Correction approved',
    correction_rejected: 'Correction rejected',
    revision_applied: 'RevisionApplied',
    referred: 'Referred to expert',
    released: 'Released',
    process_ended: 'Process ended',
    quarantined: 'Quarantined',
    quarantine_assignment: 'Quarantine assignment',
    quarantine_assignment_updated: 'Quarantine assignment updated',
    quarantine_assignment_cancelled: 'Quarantine assignment cancelled',
    quarantine_released: 'Quarantine released',
    review_started: 'Review started',
    resubmitted: 'Resubmitted',
    expert_decision: 'Expert decision received',
  }
  return titles[outcome]
}

interface ReplayEntry {
  actorId: string
  fingerprint: string
  result: unknown
}

export function createFixtureReviewAdapter(options: FixtureReviewAdapterOptions): ReviewPort {
  const getActor = options.actor ?? (() => DEFAULT_SUPERVISOR_ACTOR)
  const readBaseWorkspace = options.readBaseWorkspace ?? (() => structuredClone(dashboardWorkspace))
  const readBaseDetail = options.readBaseDetail ?? getObservationReviewFixture
  const now = () => localIso(options.clock.now())

  // Overlay state mutated only by explicit Review commands; reads never mutate or write browser storage.
  const observationOverrides = new Map<string, ReviewObservation>()
  const detailOverrides = new Map<string, ObservationReview>()
  const claimedByObservation = new Map<string, string>()
  const correctionOverrides = new Map<string, Correction>()
  const addedCorrectionIds: string[] = []
  const referralOverrides = new Map<string, Referral>()
  const addedReferralIds: string[] = []
  const quarantineOverrides = new Map<string, DivisionQuarantine>()
  const addedQuarantineIds: string[] = []
  const divisionStatusOverrides = new Map<string, DivisionOperationalStatus>()
  const addedDecisions: ReviewDecision[] = []
  const followUpAdded = new Set<string>()
  const followUpRemoved = new Set<string>()
  const createdAssignments: CreatedQuarantineAssignment[] = []
  const fieldworkOverrides = new Map<string, FieldworkAssignmentState['overrides'][number]>()
  const assignmentHistoryEntries: AssignmentHistoryActivityEntry[] = []
  const idempotencyStore = new Map<string, ReplayEntry>()

  function requireSupervisor(): FixtureActor {
    const actor = getActor()
    if (!actor) throw new AppError('unauthorized', 'Sign in to review observations.')
    if (actor.status !== 'active' || actor.role !== 'SUPERVISOR') {
      throw new AppError('forbidden', 'Only Supervisors can use the Review module.')
    }
    return actor
  }

  function inActorEstateScope(actor: FixtureActor, estateId: string, workspaceEstates?: ReviewWorkspace['estates']): boolean {
    if (actor.estateIds) return actor.estateIds.includes(estateId)
    return workspaceEstates ? workspaceEstates.some(({ id }) => id === estateId) : true
  }

  function divisionKey(estateId: string, divisionId: string): string {
    return `${estateId}::${divisionId}`
  }

  function buildWorkspace(actor: FixtureActor): ReviewWorkspace {
    const base = readBaseWorkspace()
    const estates = actor.estateIds
      ? base.estates.filter((estate) => actor.estateIds!.includes(estate.id))
      : base.estates
    const estateIds = new Set(estates.map(({ id }) => id))
    const divisions = base.divisions
      .filter((division) => !actor.estateIds || estateIds.has(division.estateId))
      .map((division) => {
        const override = divisionStatusOverrides.get(divisionKey(division.estateId, division.id))
        return override ? { ...division, operationalStatus: override } : division
      })

    const observations = base.observations
      .filter((obs) => !actor.estateIds || estateIds.has(obs.estate.id))
      .map((obs) => structuredClone(observationOverrides.get(obs.id) ?? obs))

    const obsMap = new Map(observations.map((obs) => [obs.id, obs]))

    const corrections: Correction[] = [
      ...base.corrections
        .filter((item) => estateIds.has(item.observation.estate.id))
        .map((item) => {
          const override = correctionOverrides.get(item.id)
          if (override) return structuredClone(override)
          const updatedObs = obsMap.get(item.observation.id)
          return updatedObs ? { ...item, observation: structuredClone(updatedObs) } : item
        }),
      ...addedCorrectionIds
        .map((id) => correctionOverrides.get(id)!)
        .filter((item) => estateIds.has(item.observation.estate.id))
        .map((item) => structuredClone(item)),
    ]

    const referrals: Referral[] = [
      ...base.referrals
        .filter((item) => estateIds.has(item.observation.estate.id))
        .map((item) => {
          const override = referralOverrides.get(item.id)
          if (override) return structuredClone(override)
          const updatedObs = obsMap.get(item.observation.id)
          return updatedObs ? { ...item, observation: structuredClone(updatedObs) } : item
        }),
      ...addedReferralIds
        .map((id) => referralOverrides.get(id)!)
        .filter((item) => estateIds.has(item.observation.estate.id))
        .map((item) => structuredClone(item)),
    ]

    const divisionQuarantines: DivisionQuarantine[] = [
      ...base.divisionQuarantines
        .filter((item) => !item?.estate?.id || estateIds.has(item.estate.id))
        .map((item) => (item?.id && quarantineOverrides.has(item.id) ? structuredClone(quarantineOverrides.get(item.id)!) : item)),
      ...addedQuarantineIds
        .map((id) => quarantineOverrides.get(id)!)
        .filter((item) => estateIds.has(item.estate.id))
        .map((item) => structuredClone(item)),
    ]

    const decisions: ReviewDecision[] = [
      ...base.decisions,
      ...addedDecisions.map((item) => structuredClone(item)),
    ]

    const followUpSet = new Set(base.followUpObservationIds)
    for (const removed of followUpRemoved) followUpSet.delete(removed)
    for (const added of followUpAdded) followUpSet.add(added)

    return {
      ...base,
      actor: { id: actor.id, fullName: actor.fullName },
      estates,
      divisions,
      observations,
      corrections,
      referrals,
      divisionQuarantines,
      quarantine: base.quarantine.filter((item) => !item?.estate?.id || estateIds.has(item.estate.id)),
      decisions,
      followUpObservationIds: [...followUpSet].filter((id) => obsMap.has(id)),
    }
  }

  function expertsForEstate(workspace: ReviewWorkspace, estateId: string): ExpertOption[] {
    return SEED_EXPERTS
      .filter((expert) => expert.status === 'active' && expert.estateIds.includes(estateId))
      .map((expert) => {
        const dynamicCases = workspace.referrals
          .filter((ref) => ref.expert.id === expert.id && ref.caseStatus === 'awaiting_diagnosis' && linkedCaseId(ref))
          .map((ref) => linkedCaseId(ref)!)
        const awaitingCaseIds = [...new Set([...expert.baseAwaitingCaseIds, ...dynamicCases])].sort()
        return {
          id: expert.id,
          fullName: expert.fullName,
          estateIds: [...expert.estateIds],
          awaitingCaseIds,
        }
      })
  }

  function activeDivisionQuarantine(workspace: ReviewWorkspace, estateId: string, divisionId: string): DivisionQuarantine | null {
    const { records } = scopedDivisionOperations(workspace)
    return records.find((record) => record.status === 'Active' && record.estate.id === estateId && record.division.id === divisionId) ?? null
  }

  async function resolveScopedDetail(actor: FixtureActor, observationId: string, signal?: AbortSignal): Promise<{ workspace: ReviewWorkspace; detail: ObservationReview }> {
    signal?.throwIfAborted()
    if (!observationId || observationId !== observationId.trim()) {
      throw new AppError('not_found', 'This observation is unavailable in the Review development preview.')
    }
    const workspace = buildWorkspace(actor)
    const scopedObs = scopedWorkspaceObservation(workspace, observationId)
    if (!scopedObs) {
      throw new AppError('not_found', 'This observation is unavailable in the Review development preview.')
    }
    const existingOverride = detailOverrides.get(observationId)
    const base = existingOverride ? structuredClone(existingOverride) : await readBaseDetail(observationId, signal)
    signal?.throwIfAborted()

    const referral = workspace.referrals.find((item) => item.observation.id === observationId)
    const correctionsForObs = workspace.corrections.filter((item) => item.observation.id === observationId)
    const latestCorrection = correctionsForObs[correctionsForObs.length - 1]

    const enriched: ObservationReview = {
      ...base,
      observation: structuredClone(scopedObs),
      correctionId: latestCorrection?.id ?? base.correctionId,
      referralId: referral?.id ?? base.referralId,
      referral: referral ? { id: referral.id, caseId: linkedCaseId(referral), expert: referral.expert.fullName } : base.referral,
      experts: base.experts.length > 0 ? structuredClone(base.experts) : expertsForEstate(workspace, scopedObs.estate.id),
      catalog: base.catalog.length > 0 ? structuredClone(base.catalog) : structuredClone([...SEED_CATALOG]),
      divisionQuarantine: activeDivisionQuarantine(workspace, scopedObs.estate.id, scopedObs.division.id),
      requests: correctionsForObs.length > 0
        ? correctionsForObs.map((item) => ({
            correctionId: item.id,
            onRevision: item.requestedRevision - 1,
            requestedRevision: item.requestedRevision,
            requestedBy: item.requestedBy.fullName,
            requestedAt: item.requestedAt,
            items: [...item.items],
            message: item.message,
            status: item.status,
            version: item.version,
          }))
        : base.requests,
    }
    return { workspace, detail: structuredClone(enriched) }
  }

  function validateLatestRevision(detail: ObservationReview): ReviewRevision {
    const { observation, revisions } = detail
    const validIds =
      revisions.length > 0 &&
      revisions.every((rev) => typeof rev.id === 'string' && Boolean(rev.id.trim()) && rev.observationId === observation.id) &&
      new Set(revisions.map(({ id }) => id)).size === revisions.length
    const matching = revisions.filter(({ number }) => number === observation.revisionNumber)
    if (!validIds || !Number.isSafeInteger(observation.revisionNumber) || observation.revisionNumber <= 0 || matching.length !== 1) {
      throw new AppError('conflict', 'The latest submitted revision for this observation is invalid or unavailable.')
    }
    return matching[0]
  }

  function checkReplay<T>(actor: FixtureActor, key: string, fingerprint: string): T | undefined {
    if (!key.trim()) throw new AppError('validation', 'An idempotency key is required.')
    const found = idempotencyStore.get(`${actor.id}::${key}`)
    if (!found) return undefined
    if (found.fingerprint !== fingerprint) {
      throw new AppError('conflict', 'Idempotency key was already used with different decision parameters.')
    }
    return structuredClone(found.result) as T
  }

  function saveReplay<T>(actor: FixtureActor, key: string, fingerprint: string, result: T): T {
    idempotencyStore.set(`${actor.id}::${key}`, { actorId: actor.id, fingerprint, result: structuredClone(result) })
    return structuredClone(result)
  }

  function nextDecisionId(workspace: ReviewWorkspace): string {
    return nextId(workspace.decisions.map((item) => item.id), 'DEC-')
  }

  function appendObservationDecision(
    workspace: ReviewWorkspace,
    detail: ObservationReview,
    latest: ReviewRevision,
    actor: FixtureActor,
    params: {
      type: ReviewDecision['type']
      outcome: DecisionOutcome
      recordId: string
      note: string | null
      from: ReviewStatus
      to: ReviewStatus | 'history'
      at: string
    },
  ): ReviewDecision {
    const id = nextDecisionId(workspace)
    const transition: DecisionTransition = { from: params.from, to: params.to }
    const decision: ReviewDecision = {
      id,
      type: params.type,
      outcome: params.outcome,
      recordId: params.recordId,
      targetId: detail.observation.id,
      decidedBy: { id: actor.id, fullName: actor.fullName },
      decidedAt: params.at,
      note: params.note,
      revision: { id: latest.id, number: latest.number },
      divisionId: detail.observation.division.id,
      transition,
      actorRole: actor.role,
    }
    addedDecisions.push(decision)

    const targetRev = detail.revisions.find((rev) => rev.id === latest.id)!
    targetRev.decisions.push({
      id: decision.id,
      outcome: decision.outcome,
      decidedAt: decision.decidedAt,
      decidedBy: actor.fullName,
      note: decision.note,
      transition,
      actorRole: actor.role,
    })
    if (params.to !== 'history') {
      targetRev.statusLabel = REVIEW_STATUS_LABEL[params.to]
    }

    detail.history.push({
      id: decision.id,
      title: decisionTitle(params.outcome),
      at: params.at,
      by: actor.fullName,
      detail: `${WORKFLOW_TARGET_LABEL[params.from]} → ${WORKFLOW_TARGET_LABEL[params.to]} · Revision ${latest.number} · ${latest.id}`,
      state: 'done',
    })
    return decision
  }

  function ensureClaimantAllowed(actor: FixtureActor, observationId: string): void {
    const claimant = claimedByObservation.get(observationId) ?? DEFAULT_SUPERVISOR_ACTOR.id
    if (claimant !== actor.id) {
      throw new AppError('forbidden', 'Only the claiming Supervisor can record a decision on this observation.')
    }
  }

  async function runObservationDecision(
    observationId: string,
    decisionKind: ObservationDecision,
    meta: DecisionMeta,
    fingerprintPayload: unknown,
    apply: (ctx: {
      actor: FixtureActor
      workspace: ReviewWorkspace
      detail: ObservationReview
      latest: ReviewRevision
      at: string
    }) => DecisionResult,
  ): Promise<DecisionResult> {
    const actor = requireSupervisor()
    const fingerprint = JSON.stringify([decisionKind, observationId, meta.expectedVersion, fingerprintPayload])
    const replayed = checkReplay<DecisionResult>(actor, meta.idempotencyKey, fingerprint)
    if (replayed) return replayed

    const { workspace, detail } = await resolveScopedDetail(actor, observationId)
    if (detail.version !== meta.expectedVersion) {
      throw new AppError('conflict', 'Another reviewer changed this record. Refresh before deciding.')
    }
    if (isObservationArchived(detail.observation)) {
      throw new AppError('conflict', 'This observation is archived and read-only; no further decisions can be recorded.')
    }
    const status = detail.observation.reviewStatus
    if (!canDecide(status, decisionKind)) {
      throw new AppError('conflict', `This decision is not available while the observation is ${REVIEW_STATUS_LABEL[status]}.`)
    }
    if (status === 'in_review') ensureClaimantAllowed(actor, observationId)

    const latest = validateLatestRevision(detail)
    if (
      (decisionKind === 'verify' || decisionKind === 'flag') &&
      latest.decisions.some((item) => item.outcome === 'verified' || item.outcome === 'flagged')
    ) {
      throw new AppError('conflict', 'A verify or flag decision is already recorded for this review version.')
    }

    const at = now()
    // Any resubmitted/approved correction answered by the reviewed revision is completed on decision.
    for (const corr of workspace.corrections) {
      if (corr.observation.id === observationId && (corr.status === 'resubmitted' || corr.status === 'approved')) {
        const updatedCorr: Correction = {
          ...corr,
          status: 'applied',
          approvedAt: corr.approvedAt ?? at,
          appliedAt: at,
          appliedRevision: latest.number,
          version: corr.version + 1,
        }
        correctionOverrides.set(updatedCorr.id, updatedCorr)
      }
    }

    const result = apply({ actor, workspace, detail, latest, at })
    detail.version += 1
    detail.nextRevisionNumber = detail.observation.revisionNumber + 1
    observationOverrides.set(observationId, structuredClone(detail.observation))
    detailOverrides.set(observationId, structuredClone(detail))
    return saveReplay(actor, meta.idempotencyKey, fingerprint, result)
  }

  function workersForDivision(divisionId: string, exceptAssignmentId?: string): QuarantineWorkerOption[] {
    return SEED_WORKERS
      .filter((worker) => worker.divisionIds.includes(divisionId))
      .map((worker) => {
        const createdActive = createdAssignments.find(
          (asg) =>
            asg.id !== exceptAssignmentId &&
            asg.worker?.id === worker.id &&
            (asg.status === 'assigned' || asg.status === 'in_progress'),
        )
        const activeAssignment = createdActive
          ? { id: createdActive.id, title: createdActive.title, status: createdActive.status }
          : worker.initialActiveAssignment && worker.initialActiveAssignment.id !== exceptAssignmentId
            ? {
                id: worker.initialActiveAssignment.id,
                title: worker.initialActiveAssignment.title,
                status: worker.initialActiveAssignment.status,
              }
            : null
        return {
          id: worker.id,
          fullName: worker.fullName,
          activeAssignment,
        }
      })
  }

  function recordAssignmentHistoryEntry(entry: Omit<AssignmentHistoryActivityEntry, 'id'>): AssignmentHistoryActivityEntry {
    const id = nextId(assignmentHistoryEntries.map((item) => item.id), 'ASGH-')
    const created: AssignmentHistoryActivityEntry = { id, ...entry }
    assignmentHistoryEntries.push(created)
    return created
  }

  function currentFieldworkState(): FieldworkAssignmentState {
    return {
      overrides: [...fieldworkOverrides.values()].map((item) => structuredClone(item)),
      historyEntries: assignmentHistoryEntries.map((item) => structuredClone(item)),
    }
  }

  return {
    async getWorkspace(signal) {
      signal?.throwIfAborted()
      const actor = requireSupervisor()
      return structuredClone(buildWorkspace(actor))
    },

    async getObservationReview(observationId, signal) {
      signal?.throwIfAborted()
      const actor = requireSupervisor()
      const { detail } = await resolveScopedDetail(actor, observationId, signal)
      return detail
    },

    async claim(observationId) {
      const actor = requireSupervisor()
      const { workspace, detail } = await resolveScopedDetail(actor, observationId)
      if (isObservationArchived(detail.observation)) {
        throw new AppError('conflict', 'This observation is archived and read-only; it cannot initiate a division quarantine.')
      }
      if (isObservationArchived(detail.observation)) {
        throw new AppError('conflict', 'This observation is archived and read-only; it cannot be claimed.')
      }
      const before = detail.observation.reviewStatus
      if (!canStartReview(before)) {
        throw new AppError('conflict', `Cannot claim an observation while its status is ${REVIEW_STATUS_LABEL[before]}.`)
      }
      const latest = validateLatestRevision(detail)
      const at = now()

      detail.observation.reviewStatus = 'in_review'
      detail.version += 1
      claimedByObservation.set(observationId, actor.id)
      latest.statusLabel = REVIEW_STATUS_LABEL.in_review

      if (before === 'submitted') {
        detail.history.push({
          id: `claimed-${detail.version}`,
          title: 'Claimed for review',
          at,
          by: actor.fullName,
          detail: null,
          state: 'done',
        })
      } else {
        for (const corr of workspace.corrections) {
          if (corr.observation.id === observationId && (corr.status === 'resubmitted' || corr.status === 'approved')) {
            const applied: Correction = {
              ...corr,
              status: 'applied',
              approvedAt: corr.approvedAt ?? at,
              appliedAt: at,
              appliedRevision: latest.number,
              version: corr.version + 1,
            }
            correctionOverrides.set(applied.id, applied)
          }
        }
        detail.history.push({
          id: `start-${latest.number}-${detail.version}`,
          title: `Review started on version ${latest.number}`,
          at,
          by: actor.fullName,
          detail: `${WORKFLOW_TARGET_LABEL[before]} → ${WORKFLOW_TARGET_LABEL.in_review}`,
          state: 'done',
        })
      }

      observationOverrides.set(observationId, structuredClone(detail.observation))
      detailOverrides.set(observationId, structuredClone(detail))
      const refreshed = await resolveScopedDetail(actor, observationId)
      return refreshed.detail
    },

    async verify(observationId, input, meta) {
      return runObservationDecision(observationId, 'verify', meta, input, ({ actor, workspace, detail, latest, at }) => {
        const before = detail.observation.reviewStatus
        detail.observation.reviewStatus = RESULTING_STATUS.verify
        const decision = appendObservationDecision(workspace, detail, latest, actor, {
          type: 'verification',
          outcome: 'verified',
          recordId: detail.reviewId,
          note: input.note.trim() || null,
          from: before,
          to: RESULTING_STATUS.verify,
          at,
        })
        return { decision }
      })
    },

    async flag(observationId, input, meta) {
      return runObservationDecision(observationId, 'flag', meta, input, ({ actor, workspace, detail, latest, at }) => {
        const before = detail.observation.reviewStatus
        detail.observation.reviewStatus = RESULTING_STATUS.flag
        followUpRemoved.delete(observationId)
        followUpAdded.add(observationId)
        const decision = appendObservationDecision(workspace, detail, latest, actor, {
          type: 'flag',
          outcome: 'flagged',
          recordId: detail.reviewId,
          note: formatFlagDecisionNote(input),
          from: before,
          to: RESULTING_STATUS.flag,
          at,
        })
        return { decision }
      })
    },

    async requestCorrection(observationId, input, meta) {
      return runObservationDecision(observationId, 'requestCorrection', meta, input, ({ actor, workspace, detail, latest, at }) => {
        const openExisting = workspace.corrections.some(
          (item) =>
            item.observation.id === observationId &&
            ['requested', 'resubmitted', 'approved'].includes(item.status),
        )
        if (openExisting) {
          throw new AppError('conflict', 'An open correction already exists for this observation.')
        }
        const before = detail.observation.reviewStatus
        detail.observation.reviewStatus = RESULTING_STATUS.requestCorrection
        followUpAdded.delete(observationId)
        followUpRemoved.add(observationId)

        const baseId = observationId.replace('OBS-', 'COR-')
        const existingIds = workspace.corrections.map((item) => item.id)
        const id = existingIds.includes(baseId) ? nextId(existingIds, `${baseId}-`) : baseId

        const correction: Correction = {
          id,
          observation: structuredClone(detail.observation),
          requestedBy: { id: actor.id, fullName: actor.fullName },
          requestedAt: at,
          requestedRevision: latest.number + 1,
          items: [...input.items],
          message: input.message.trim(),
          status: 'requested',
          version: 1,
          revision: null,
          appliedRevision: null,
          approvedAt: null,
          appliedAt: null,
          rejection: null,
          evidenceImageId: latest.photo?.imageId ?? detail.evidence?.imageId ?? null,
        }
        correctionOverrides.set(id, correction)
        addedCorrectionIds.push(id)
        detail.correctionId = id

        const decision = appendObservationDecision(workspace, detail, latest, actor, {
          type: 'correction',
          outcome: 'correction_requested',
          recordId: id,
          note: input.message.trim(),
          from: before,
          to: RESULTING_STATUS.requestCorrection,
          at,
        })
        return { decision, correction: structuredClone(correction) }
      })
    },

    async refer(observationId, input, meta) {
      return runObservationDecision(observationId, 'refer', meta, input, ({ actor, workspace, detail, latest, at }) => {
        const expert = SEED_EXPERTS.find(
          (item) =>
            item.id === input.expertId &&
            item.status === 'active' &&
            item.estateIds.includes(detail.observation.estate.id),
        )
        if (!expert) {
          throw new AppError('validation', 'The selected disease expert does not cover this estate.', {
            details: [{ path: 'expertId', message: 'Select a disease expert for this estate' }],
          })
        }
        if (workspace.referrals.some((item) => item.observation.id === observationId)) {
          throw new AppError('conflict', 'A referral already exists for this observation.')
        }

        const before = detail.observation.reviewStatus
        detail.observation.reviewStatus = RESULTING_STATUS.refer
        const baseId = observationId.replace('OBS-', 'REF-')
        const existingIds = workspace.referrals.map((item) => item.id)
        const id = existingIds.includes(baseId) ? nextId(existingIds, `${baseId}-`) : baseId

        // Review owns referral initiation only: starts as pending_case_link with no fabricated case or diagnosis.
        const referral: Referral = {
          id,
          observation: structuredClone(detail.observation),
          expert: { id: expert.id, fullName: expert.fullName },
          referredBy: { id: actor.id, fullName: actor.fullName },
          referredAt: at,
          note: input.note.trim(),
          linkStatus: 'pending_case_link',
          caseId: null,
          caseCreatedAt: null,
          caseStatus: null,
          diagnosis: null,
        }
        referralOverrides.set(id, referral)
        addedReferralIds.push(id)
        detail.referralId = id
        detail.referral = { id, caseId: null, expert: expert.fullName }

        const decision = appendObservationDecision(workspace, detail, latest, actor, {
          type: 'referral',
          outcome: 'referred',
          recordId: id,
          note: input.note.trim(),
          from: before,
          to: RESULTING_STATUS.refer,
          at,
        })
        return { decision, referral: structuredClone(referral) }
      })
    },

    async endProcess(observationId, input, meta) {
      const actor = requireSupervisor()
      const reason = input.reason.trim()
      if (!reason) {
        throw new AppError('validation', 'Enter the reason for ending the process', {
          details: [{ path: 'reason', message: 'Enter the reason for ending the process' }],
        })
      }
      const fingerprint = JSON.stringify(['endProcess', observationId, meta.expectedVersion, reason])
      const replayed = checkReplay<DecisionResult>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const { workspace, detail } = await resolveScopedDetail(actor, observationId)
      if (isObservationArchived(detail.observation)) {
        throw new AppError('conflict', 'This observation is archived and read-only; it cannot initiate a division quarantine.')
      }
      if (detail.version !== meta.expectedVersion) {
        throw new AppError('conflict', 'Another reviewer changed this record. Refresh before ending the process.')
      }
      const status = detail.observation.reviewStatus
      if (!canEndProcess(status, detail.observation.processEndedAt, detail.observation.archivedAt)) {
        throw new AppError(
          'conflict',
          isObservationArchived(detail.observation)
            ? 'The review process for this observation has already ended and is archived.'
            : `End Process is not available while the observation is ${REVIEW_STATUS_LABEL[status]}.`,
        )
      }
      const latest = validateLatestRevision(detail)
      const at = now()
      const referral = workspace.referrals.find((item) => item.observation.id === observationId)

      detail.observation.processEndedAt = at
      detail.observation.archivedAt = at
      detail.observation.finalisedAt = detail.observation.finalisedAt ?? at
      detail.version += 1
      followUpAdded.delete(observationId)
      followUpRemoved.add(observationId)

      const decision = appendObservationDecision(workspace, detail, latest, actor, {
        type: referral ? 'referral' : status === 'flagged' ? 'flag' : 'verification',
        outcome: 'process_ended',
        recordId: referral?.id ?? detail.reviewId,
        note: reason,
        from: status,
        to: 'history',
        at,
      })

      observationOverrides.set(observationId, structuredClone(detail.observation))
      detailOverrides.set(observationId, structuredClone(detail))
      return saveReplay(actor, meta.idempotencyKey, fingerprint, { decision })
    },

    async approveCorrection(correctionId, input, meta) {
      const actor = requireSupervisor()
      const fingerprint = JSON.stringify(['approveCorrection', correctionId, meta.expectedVersion, input])
      const replayed = checkReplay<DecisionResult>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const correction = workspace.corrections.find((item) => item.id === correctionId)
      if (!correction || !scopedWorkspaceObservation(workspace, correction.observation.id)) {
        throw new AppError('not_found', 'This correction is unavailable in your estate scope.')
      }
      if (correction.version !== meta.expectedVersion) {
        throw new AppError('conflict', 'This correction changed. Refresh before deciding.')
      }
      if (!canApproveCorrection(correction.status)) {
        throw new AppError('conflict', 'Only a resubmitted revision can be approved.')
      }
      const at = now()
      const updated: Correction = {
        ...correction,
        status: 'approved',
        approvedAt: at,
        version: correction.version + 1,
      }
      correctionOverrides.set(correction.id, updated)

      const { detail } = await resolveScopedDetail(actor, correction.observation.id)
      const latest = validateLatestRevision(detail)
      const decision = appendObservationDecision(workspace, detail, latest, actor, {
        type: 'correction',
        outcome: 'correction_approved',
        recordId: correction.id,
        note: input.note.trim() || null,
        from: detail.observation.reviewStatus,
        to: detail.observation.reviewStatus,
        at,
      })
      detailOverrides.set(detail.observation.id, detail)
      return saveReplay(actor, meta.idempotencyKey, fingerprint, { decision, correction: structuredClone(updated) })
    },

    async rejectCorrection(correctionId, input, meta) {
      const actor = requireSupervisor()
      const fingerprint = JSON.stringify(['rejectCorrection', correctionId, meta.expectedVersion, input])
      const replayed = checkReplay<DecisionResult>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const correction = workspace.corrections.find((item) => item.id === correctionId)
      if (!correction || !scopedWorkspaceObservation(workspace, correction.observation.id)) {
        throw new AppError('not_found', 'This correction is unavailable in your estate scope.')
      }
      if (correction.version !== meta.expectedVersion) {
        throw new AppError('conflict', 'This correction changed. Refresh before deciding.')
      }
      if (!canRejectCorrection(correction.status)) {
        throw new AppError('conflict', 'This correction can no longer be rejected.')
      }
      const at = now()
      const { detail } = await resolveScopedDetail(actor, correction.observation.id)
      const before = detail.observation.reviewStatus
      if (detail.observation.reviewStatus === 'resubmitted') {
        detail.observation.reviewStatus = 'correction_requested'
        detail.version += 1
        observationOverrides.set(detail.observation.id, structuredClone(detail.observation))
      }
      const updated: Correction = {
        ...correction,
        observation: structuredClone(detail.observation),
        status: 'rejected',
        rejection: {
          at,
          by: { id: actor.id, fullName: actor.fullName },
          reason: input.reason.trim(),
          message: input.message.trim(),
        },
        version: correction.version + 1,
      }
      correctionOverrides.set(correction.id, updated)

      const latest = validateLatestRevision(detail)
      const decision = appendObservationDecision(workspace, detail, latest, actor, {
        type: 'correction',
        outcome: 'correction_rejected',
        recordId: correction.id,
        note: input.reason.trim(),
        from: before,
        to: detail.observation.reviewStatus,
        at,
      })
      detailOverrides.set(detail.observation.id, detail)
      return saveReplay(actor, meta.idempotencyKey, fingerprint, { decision, correction: structuredClone(updated) })
    },

    async simulateRevisionApplied(correctionId, expectedVersion) {
      const actor = requireSupervisor()
      const workspace = buildWorkspace(actor)
      const correction = workspace.corrections.find((item) => item.id === correctionId)
      if (!correction || !scopedWorkspaceObservation(workspace, correction.observation.id)) {
        throw new AppError('not_found', 'This correction is unavailable in your estate scope.')
      }
      if (correction.version !== expectedVersion) {
        throw new AppError('conflict', 'This correction changed. Refresh before continuing.')
      }
      if (!canApplyRevision(correction.status)) {
        throw new AppError('conflict', 'RevisionApplied can only follow an approved correction.')
      }
      const { detail } = await resolveScopedDetail(actor, correction.observation.id)
      if (!['correction_requested', 'resubmitted', 'in_review'].includes(detail.observation.reviewStatus)) {
        throw new AppError('contract_mismatch', 'The observation is not awaiting this correction.')
      }
      const at = now()
      detail.observation.reviewStatus = 'in_review'
      detail.version += 1
      claimedByObservation.set(detail.observation.id, actor.id)
      const latest = validateLatestRevision(detail)
      latest.statusLabel = REVIEW_STATUS_LABEL.in_review
      detail.history.push({
        id: `revision-applied-${correction.id}-${detail.version}`,
        title: 'RevisionApplied',
        at,
        by: actor.fullName,
        detail: `${correction.id} applied · Revision ${latest.number} · ${latest.id}`,
        state: 'done',
      })
      observationOverrides.set(detail.observation.id, structuredClone(detail.observation))
      detailOverrides.set(detail.observation.id, structuredClone(detail))

      const updated: Correction = {
        ...correction,
        observation: structuredClone(detail.observation),
        status: 'applied',
        appliedAt: at,
        appliedRevision: correction.requestedRevision,
        version: correction.version + 1,
      }
      correctionOverrides.set(correction.id, updated)
      return structuredClone(updated)
    },

    async simulateResubmission(correctionId, input, expectedVersion) {
      const actor = requireSupervisor()
      const workspace = buildWorkspace(actor)
      const correction = workspace.corrections.find((item) => item.id === correctionId)
      if (!correction || !scopedWorkspaceObservation(workspace, correction.observation.id)) {
        throw new AppError('not_found', 'This correction is unavailable in your estate scope.')
      }
      if (correction.version !== expectedVersion) {
        throw new AppError('conflict', 'This correction changed. Refresh before continuing.')
      }
      const { detail } = await resolveScopedDetail(actor, correction.observation.id)
      if (!canResubmit(correction.status, detail.observation.reviewStatus)) {
        throw new AppError('conflict', 'Only a requested correction can be resubmitted.')
      }
      const latest = validateLatestRevision(detail)
      if (correction.requestedRevision !== latest.number + 1) {
        throw new AppError('contract_mismatch', 'The correction does not follow the latest revision.')
      }

      const at = now()
      const nextNumber = latest.number + 1
      const nextRevId = `${detail.observation.id.replace('OBS-', 'OBSR-')}-${nextNumber}`
      const baseImageId = (latest.photo?.imageId ?? detail.observation.id.replace('OBS-', 'IMG-')).replace(/-V\d+$/, '')
      const nextImageId = input.retakePhoto ? `${baseImageId}-V${nextNumber}` : (latest.photo?.imageId ?? baseImageId)

      // Preserve earlier revisions untouched (append-only immutable snapshot).
      const newRevision: ReviewRevision = {
        ...structuredClone(latest),
        id: nextRevId,
        number: nextNumber,
        submittedAt: at,
        submittedBy: structuredClone(detail.observation.fieldWorker),
        correctionId: correction.id,
        note: input.note.trim(),
        photo: {
          imageId: nextImageId,
          altText: `Synthetic tea leaf evidence placeholder for ${detail.observation.id}, revision ${nextNumber}`,
        },
        statusLabel: REVIEW_STATUS_LABEL.resubmitted,
        decisions: [],
      }

      detail.revisions.push(newRevision)
      detail.observation.revisionNumber = nextNumber
      detail.observation.reviewStatus = 'resubmitted'
      detail.fieldNote = newRevision.note
      detail.nextRevisionNumber = nextNumber + 1
      detail.version += 1
      detail.history.push({
        id: nextRevId,
        title: `Version ${nextNumber} resubmitted`,
        at,
        by: detail.observation.fieldWorker.fullName,
        detail: `${nextRevId} · received from mobile`,
        state: 'done',
      })

      const changes: Array<{ field: string; before: string; after: string }> = []
      if ((latest.note ?? '') !== newRevision.note) {
        changes.push({ field: 'Field notes', before: latest.note ?? 'Not recorded', after: newRevision.note ?? 'Not recorded' })
      }
      if ((latest.photo?.imageId ?? '') !== nextImageId) {
        changes.push({ field: 'Evidence reference', before: latest.photo?.imageId ?? 'None', after: nextImageId })
      }

      const updated: Correction = {
        ...correction,
        observation: structuredClone(detail.observation),
        status: 'resubmitted',
        version: correction.version + 1,
        revision: {
          id: nextRevId,
          number: nextNumber,
          submittedAt: at,
          changes,
        },
      }
      correctionOverrides.set(correction.id, updated)
      observationOverrides.set(detail.observation.id, structuredClone(detail.observation))
      detailOverrides.set(detail.observation.id, structuredClone(detail))
      return structuredClone(updated)
    },

    async recordExpertDiagnosis(observationId) {
      void observationId
      const actor = requireSupervisor()
      const workspace = buildWorkspace(actor)
      if (!scopedWorkspaceObservation(workspace, observationId)) {
        throw new AppError('not_found', 'This observation is unavailable in your estate scope.')
      }
      if (!canRecordDiagnosis(workspace.observations.find((o) => o.id === observationId)!.reviewStatus)) {
        throw new AppError('conflict', 'Expert diagnosis recording belongs to the Cases workflow.')
      }
      throw new AppError('forbidden', 'Expert diagnosis mutations are owned by the Cases service.')
    },

    async closeExpertCase(observationId) {
      void observationId
      requireSupervisor()
      throw new AppError('forbidden', 'Case closure mutations are owned by the Cases service.')
    },

    async quarantineDivision(observationId, input, meta) {
      const actor = requireSupervisor()
      const reason = input.reason.trim()
      if (!reason) {
        throw new AppError('validation', 'Enter the quarantine reason', {
          details: [{ path: 'reason', message: 'Enter the quarantine reason' }],
        })
      }
      const fingerprint = JSON.stringify(['quarantineDivision', observationId, reason])
      const replayed = checkReplay<ObservationReview>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const { workspace, detail } = await resolveScopedDetail(actor, observationId)
      if (isObservationArchived(detail.observation)) {
        throw new AppError('conflict', 'This observation is archived and read-only; it cannot initiate a division quarantine.')
      }
      const { estate, division } = detail.observation
      const existingActive = activeDivisionQuarantine(workspace, estate.id, division.id)
      if (existingActive) {
        throw new AppError(
          'conflict',
          `${division.name} (${division.id}) is already under Restricted Operations (${existingActive.id}).`,
        )
      }
      const referral = workspace.referrals.find((item) => item.observation.id === observationId)
      if (!referral?.diagnosis) {
        throw new AppError('conflict', 'Record the expert diagnosis before quarantining the division.')
      }

      const at = now()
      const id = nextId(workspace.divisionQuarantines.map((item) => item.id), 'DQ-')
      const diagnosis = detail.expertDiagnosis ?? {
        caseId: linkedCaseId(referral),
        referralId: referral.id,
        observationId,
        estate: { ...estate },
        division: { ...division },
        expert: referral.expert.fullName,
        diagnosedAt: referral.diagnosis.at,
        caseStatus: 'Diagnosed',
        closedAt: null,
        disease: { ...referral.diagnosis.disease },
        catalogVersion: detail.observation.catalogVersion,
        symptomsConfirmed: detail.symptoms.join(', '),
        severity: (referral.diagnosis.severity as 'Low' | 'Moderate' | 'High' | 'Critical' | null) ?? null,
        clinicalFindings: referral.diagnosis.statement,
        reasoning: '',
        recommendedAction: '',
        followUpDescription: '',
        monitoringWindow: '',
        inspectionFocus: '',
      }

      const record: DivisionQuarantine = {
        id,
        estate: { ...estate },
        division: { ...division },
        observationId,
        caseId: linkedCaseId(referral),
        referralId: referral.id,
        disease: { ...referral.diagnosis.disease },
        severity: referral.diagnosis.severity,
        reason,
        policy: 'Restricted Operations',
        status: 'Active',
        release: null,
        operationalStatus: 'restricted',
        initiatedBy: actor.fullName,
        initiatedAt: at,
        assignments: [],
        history: [
          { id: 'QEV-001', event: 'Quarantine initiated', at, by: actor.fullName, note: reason },
          { id: 'QEV-002', event: 'Division changed to Restricted Operations', at, by: actor.fullName, note: `${division.name} (${division.id})` },
        ],
        diagnosis,
      }

      quarantineOverrides.set(id, record)
      addedQuarantineIds.push(id)
      divisionStatusOverrides.set(divisionKey(estate.id, division.id), 'restricted')
      addedDecisions.push({
        id: nextDecisionId(workspace),
        type: 'quarantine',
        outcome: 'quarantined',
        recordId: id,
        targetId: id,
        decidedBy: { id: actor.id, fullName: actor.fullName },
        decidedAt: at,
        note: `${division.name} (${division.id}) set to Restricted Operations · ${linkedCaseId(referral) ?? referral.id}`,
        revision: null,
        divisionId: division.id,
        transition: null,
        actorRole: actor.role,
      })

      const refreshed = await resolveScopedDetail(actor, observationId)
      return saveReplay(actor, meta.idempotencyKey, fingerprint, refreshed.detail)
    },

    async releaseDivisionQuarantine(quarantineId, input, meta) {
      const actor = requireSupervisor()
      const reason = input.reason.trim()
      if (!reason) {
        throw new AppError('validation', 'Enter the reason for release', {
          details: [{ path: 'reason', message: 'Enter the reason for release' }],
        })
      }
      const fingerprint = JSON.stringify(['releaseDivisionQuarantine', quarantineId, reason])
      const replayed = checkReplay<DivisionQuarantine>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const { records } = scopedDivisionOperations(workspace)
      const record = records.find((item) => item.id === quarantineId)
      if (!record) {
        throw new AppError('not_found', 'This quarantine is unavailable in your estate scope.')
      }
      if (record.status !== 'Active') {
        throw new AppError('conflict', `${record.id} has already been released. No change was made.`)
      }

      const at = now()
      const nextHistoryIndex = record.history.length + 1
      const updated: DivisionQuarantine = {
        ...structuredClone(record),
        status: 'Released',
        operationalStatus: 'normal',
        release: { at, by: actor.fullName, reason },
        history: [
          ...structuredClone(record.history),
          { id: `QEV-${String(nextHistoryIndex).padStart(3, '0')}`, event: 'Quarantine released', at, by: actor.fullName, note: reason },
          {
            id: `QEV-${String(nextHistoryIndex + 1).padStart(3, '0')}`,
            event: 'Division changed to Normal Operations',
            at,
            by: actor.fullName,
            note: `${record.division.name} (${record.division.id})`,
          },
        ],
      }

      quarantineOverrides.set(record.id, updated)
      divisionStatusOverrides.set(divisionKey(record.estate.id, record.division.id), 'normal')
      addedDecisions.push({
        id: nextDecisionId(workspace),
        type: 'quarantine',
        outcome: 'quarantine_released',
        recordId: record.id,
        targetId: record.id,
        decidedBy: { id: actor.id, fullName: actor.fullName },
        decidedAt: at,
        note: `${record.division.name} (${record.division.id}) released to Normal Operations · ${reason}`,
        revision: null,
        divisionId: record.division.id,
        transition: null,
        actorRole: actor.role,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, structuredClone(updated))
    },

    async getQuarantineAssignmentOptions(quarantineId, signal) {
      signal?.throwIfAborted()
      const actor = requireSupervisor()
      const workspace = buildWorkspace(actor)
      const { records } = scopedDivisionOperations(workspace)
      const quarantine = records.find((item) => item.id === quarantineId)
      if (!quarantine) {
        throw new AppError('not_found', 'This quarantine is unavailable in your estate scope.')
      }
      return {
        quarantine: structuredClone(quarantine),
        workers: workersForDivision(quarantine.division.id),
      }
    },

    async createQuarantineAssignments(input, meta) {
      const actor = requireSupervisor()
      const fingerprint = JSON.stringify(['createQuarantineAssignments', input])
      const replayed = checkReplay<CreatedQuarantineAssignment[]>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const { records } = scopedDivisionOperations(workspace)
      const quarantine = records.find((item) => item.id === input.quarantineId)
      if (!quarantine) {
        throw new AppError('not_found', 'This quarantine is unavailable in your estate scope.')
      }
      if (quarantine.status !== 'Active') {
        throw new AppError('conflict', `Quarantine ${quarantine.id} is not active; new Quarantine Assignments cannot be created.`)
      }
      if (input.estateId !== quarantine.estate.id || input.divisionId !== quarantine.division.id) {
        throw new AppError('validation', 'Quarantine Assignments must use the active quarantine estate and division.')
      }

      const problems = quarantineAssignmentErrors(input)
      if (Object.keys(problems).length > 0) {
        const [path, message] = Object.entries(problems)[0]
        throw new AppError('validation', message, { details: [{ path, message }] })
      }

      const eligibleWorkers = workersForDivision(quarantine.division.id)
      const uniqueWorkerIds = [...new Set(input.fieldWorkerIds)]
      const resolvedWorkers = uniqueWorkerIds.map((workerId) => {
        const match = eligibleWorkers.find((worker) => worker.id === workerId)
        if (!match) {
          throw new AppError('validation', `Field Worker ${workerId} is outside the scope of ${quarantine.division.id}.`)
        }
        return match
      })

      if (input.status === 'assigned') {
        const busy = resolvedWorkers.filter((worker) => worker.activeAssignment !== null)
        if (busy.length > 0) {
          throw new AppError(
            'conflict',
            `${busy.map((worker) => worker.fullName).join(', ')} already ${busy.length === 1 ? 'has' : 'have'} an active assignment.`,
          )
        }
      }

      const at = now()
      const targets: Array<QuarantineWorkerOption | null> = resolvedWorkers.length > 0 ? resolvedWorkers : [null]
      const updatedQuarantine = structuredClone(quarantine)
      const createdBatch: CreatedQuarantineAssignment[] = []

      for (const worker of targets) {
        const id = nextId(createdAssignments.map((item) => item.id), 'ASG-Q')
        const activity = [
          `${at} · Quarantine assignment created by ${actor.fullName} under ${quarantine.id}.`,
          ...(input.status === 'assigned'
            ? [
                `${at} · Authorised under Restricted Operations by ${actor.fullName}.`,
                `${at} · Assigned to ${worker?.fullName ?? 'Field Worker'}.`,
              ]
            : [`${at} · Saved as draft (not yet authorised or dispatched).`]),
        ]
        const created: CreatedQuarantineAssignment = {
          id,
          quarantineId: quarantine.id,
          estateId: quarantine.estate.id,
          estateName: quarantine.estate.name,
          divisionId: quarantine.division.id,
          divisionName: quarantine.division.name,
          title: input.title.trim(),
          instructions: input.instructions.trim(),
          objective: input.objective.trim(),
          inspectionFocus: input.inspectionFocus.trim(),
          monitoringWindow: input.monitoringWindow.trim(),
          priority: input.priority,
          dueDate: input.dueDate,
          status: input.status,
          version: 1,
          authorisedBy: input.status === 'assigned' ? actor.id : null,
          worker: worker ? { id: worker.id, name: worker.fullName } : null,
          createdAt: at,
          updatedAt: null,
          cancelledAt: null,
          acceptedAt: null,
          submittedAt: null,
          completedAt: null,
          observationId: quarantine.observationId,
          observationIds: [],
          caseId: quarantine.caseId,
          diseaseName: quarantine.disease?.name ?? null,
          activity,
        }
        createdAssignments.push(created)
        createdBatch.push(structuredClone(created))

        recordAssignmentHistoryEntry({
          assignmentId: created.id,
          estateId: created.estateId,
          divisionId: created.divisionId,
          worker: created.worker ? { ...created.worker } : null,
          activity: input.status === 'assigned' ? 'assigned' : 'created',
          status: created.status,
          occurredAt: at,
          note: `Quarantine ${quarantine.id} · ${created.title}`,
        })

        updatedQuarantine.assignments.push({
          id: created.id,
          title: created.title,
          status: created.status,
          fieldWorker: worker?.fullName ?? null,
        })
      }

      const pushHistory = (event: string, note: string | null) => {
        updatedQuarantine.history.push({
          id: `QEV-${String(updatedQuarantine.history.length + 1).padStart(3, '0')}`,
          event,
          at,
          by: actor.fullName,
          note,
        })
      }
      const idsLabel = createdBatch.map((item) => item.id).join(', ')
      pushHistory('Quarantine assignment created', idsLabel)
      if (input.status === 'assigned') {
        pushHistory('Quarantine assignment authorised', `Authorised by ${actor.fullName}`)
        pushHistory('Quarantine assignment assigned', idsLabel)
      }

      quarantineOverrides.set(updatedQuarantine.id, updatedQuarantine)
      addedDecisions.push({
        id: nextDecisionId(workspace),
        type: 'quarantine',
        outcome: 'quarantine_assignment',
        recordId: updatedQuarantine.id,
        targetId: updatedQuarantine.id,
        decidedBy: { id: actor.id, fullName: actor.fullName },
        decidedAt: at,
        note: `${idsLabel} (${input.status})`,
        revision: null,
        divisionId: updatedQuarantine.division.id,
        transition: null,
        actorRole: actor.role,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, createdBatch)
    },

    async getCreatedQuarantineAssignments(signal) {
      signal?.throwIfAborted()
      const actor = requireSupervisor()
      const base = readBaseWorkspace()
      return createdAssignments
        .filter((item) => inActorEstateScope(actor, item.estateId, base.estates))
        .map((item) => structuredClone(item))
    },

    async updateQuarantineAssignment(assignmentId, input, meta) {
      const actor = requireSupervisor()
      const fingerprint = JSON.stringify(['updateQuarantineAssignment', assignmentId, meta.expectedVersion, input])
      const replayed = checkReplay<CreatedQuarantineAssignment>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const targetIndex = createdAssignments.findIndex((item) => item.id === assignmentId)
      const existing = targetIndex >= 0 ? createdAssignments[targetIndex] : undefined
      if (!existing || !inActorEstateScope(actor, existing.estateId, workspace.estates)) {
        throw new AppError('not_found', 'This quarantine assignment is unavailable in your estate scope.')
      }

      const lock = assignmentPreWorkLock({
        status: existing.status,
        kind: 'full',
        acceptedAt: existing.acceptedAt,
        submittedAt: existing.submittedAt,
        completedAt: existing.completedAt,
        cancelledAt: existing.cancelledAt,
        observationIds: existing.observationIds,
      })
      if (lock) {
        throw new AppError('conflict', `${lock} No changes were saved.`)
      }
      if (existing.version !== meta.expectedVersion) {
        throw new AppError('conflict', 'This assignment changed. Reload before continuing.')
      }

      const { records } = scopedDivisionOperations(workspace)
      const quarantine = records.find((item) => item.id === existing.quarantineId)
      if (!quarantine) {
        throw new AppError('not_found', 'The linked division quarantine is unavailable in your estate scope.')
      }
      if (quarantine.status !== 'Active') {
        throw new AppError('conflict', `Quarantine ${quarantine.id} is no longer active; its assignments cannot be modified.`)
      }

      const problems = quarantineAssignmentUpdateErrors(input)
      if (Object.keys(problems).length > 0) {
        const [path, message] = Object.entries(problems)[0]
        throw new AppError('validation', message, { details: [{ path, message }] })
      }

      const eligibleWorkers = workersForDivision(existing.divisionId, existing.id)
      let resolvedWorker: QuarantineWorkerOption | null = null
      if (input.fieldWorkerId) {
        const match = eligibleWorkers.find((w) => w.id === input.fieldWorkerId)
        if (!match) {
          throw new AppError('validation', `Field Worker ${input.fieldWorkerId} is outside the scope of ${existing.divisionId}.`)
        }
        if (input.status === 'assigned' && match.activeAssignment !== null) {
          throw new AppError('conflict', `${match.fullName} already has an active assignment (${match.activeAssignment.id}).`)
        }
        resolvedWorker = match
      }

      const at = now()
      const wasDraft = existing.status === 'draft'
      const reasonSuffix = input.reason?.trim() ? ` Reason: ${input.reason.trim()}` : ''
      const updatedActivity = [...existing.activity]
      if (wasDraft && input.status === 'assigned') {
        updatedActivity.push(
          `${at} · Authorised under Restricted Operations by ${actor.fullName}.`,
          `${at} · Draft assigned to ${resolvedWorker!.fullName} by ${actor.fullName}.${reasonSuffix}`,
        )
      } else {
        updatedActivity.push(
          `${at} · Quarantine assignment updated by ${actor.fullName}${resolvedWorker ? ` (${resolvedWorker.fullName})` : ' (unassigned)'}.${reasonSuffix}`,
        )
      }

      const updated: CreatedQuarantineAssignment = {
        ...existing,
        title: input.title.trim(),
        instructions: input.instructions.trim(),
        objective: input.objective.trim(),
        inspectionFocus: input.inspectionFocus.trim(),
        monitoringWindow: input.monitoringWindow.trim(),
        priority: input.priority,
        dueDate: input.dueDate,
        status: input.status,
        version: existing.version + 1,
        authorisedBy: input.status === 'assigned' ? (existing.authorisedBy ?? actor.id) : null,
        worker: resolvedWorker ? { id: resolvedWorker.id, name: resolvedWorker.fullName } : null,
        updatedAt: at,
        activity: updatedActivity,
      }
      createdAssignments[targetIndex] = updated

      const updatedQuarantine = structuredClone(quarantine)
      updatedQuarantine.assignments = updatedQuarantine.assignments.map((row) =>
        row.id === updated.id
          ? { id: updated.id, title: updated.title, status: updated.status, fieldWorker: updated.worker?.name ?? null }
          : row,
      )
      updatedQuarantine.history.push({
        id: `QEV-${String(updatedQuarantine.history.length + 1).padStart(3, '0')}`,
        event: wasDraft && input.status === 'assigned' ? 'Quarantine assignment assigned' : 'Quarantine assignment updated',
        at,
        by: actor.fullName,
        note: `${updated.id} · ${updated.title}${reasonSuffix}`,
      })
      quarantineOverrides.set(updatedQuarantine.id, updatedQuarantine)

      recordAssignmentHistoryEntry({
        assignmentId: updated.id,
        estateId: updated.estateId,
        divisionId: updated.divisionId,
        worker: updated.worker ? { ...updated.worker } : null,
        activity: wasDraft && input.status === 'assigned' ? 'assigned' : 'updated',
        status: updated.status,
        occurredAt: at,
        note: input.reason?.trim() || `${updated.title} (${updated.status})`,
      })

      addedDecisions.push({
        id: nextDecisionId(workspace),
        type: 'quarantine',
        outcome: 'quarantine_assignment_updated',
        recordId: updatedQuarantine.id,
        targetId: updatedQuarantine.id,
        decidedBy: { id: actor.id, fullName: actor.fullName },
        decidedAt: at,
        note: `${updated.id} (${updated.status})`,
        revision: null,
        divisionId: updatedQuarantine.division.id,
        transition: null,
        actorRole: actor.role,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, structuredClone(updated))
    },

    async removeQuarantineAssignment(assignmentId, input, meta) {
      const actor = requireSupervisor()
      const problems = removeAssignmentErrors(input)
      if (Object.keys(problems).length > 0) {
        const [path, message] = Object.entries(problems)[0]
        throw new AppError('validation', message, { details: [{ path, message }] })
      }
      const reason = input.reason.trim()
      const fingerprint = JSON.stringify(['removeQuarantineAssignment', assignmentId, meta.expectedVersion, reason])
      const replayed = checkReplay<CreatedQuarantineAssignment>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const workspace = buildWorkspace(actor)
      const targetIndex = createdAssignments.findIndex((item) => item.id === assignmentId)
      const existing = targetIndex >= 0 ? createdAssignments[targetIndex] : undefined
      if (!existing || !inActorEstateScope(actor, existing.estateId, workspace.estates)) {
        throw new AppError('not_found', 'This quarantine assignment is unavailable in your estate scope.')
      }

      const lock = assignmentPreWorkLock({
        status: existing.status,
        kind: 'full',
        acceptedAt: existing.acceptedAt,
        submittedAt: existing.submittedAt,
        completedAt: existing.completedAt,
        cancelledAt: existing.cancelledAt,
        observationIds: existing.observationIds,
      })
      if (lock) {
        throw new AppError('conflict', `${lock} No changes were saved.`)
      }
      if (existing.version !== meta.expectedVersion) {
        throw new AppError('conflict', 'This assignment changed. Reload before continuing.')
      }

      const at = now()
      const wasDraft = existing.status === 'draft'
      const updated: CreatedQuarantineAssignment = {
        ...existing,
        status: 'cancelled',
        version: existing.version + 1,
        cancelledAt: at,
        updatedAt: at,
        activity: [
          ...existing.activity,
          `${at} · ${wasDraft ? 'Quarantine draft cancelled' : 'Quarantine assignment cancelled'} by ${actor.fullName}. Reason: ${reason}`,
        ],
      }
      createdAssignments[targetIndex] = updated

      const { records } = scopedDivisionOperations(workspace)
      const quarantine = records.find((item) => item.id === existing.quarantineId)
      if (quarantine) {
        const updatedQuarantine = structuredClone(quarantine)
        updatedQuarantine.assignments = updatedQuarantine.assignments.map((row) =>
          row.id === updated.id ? { ...row, status: 'cancelled' } : row,
        )
        updatedQuarantine.history.push({
          id: `QEV-${String(updatedQuarantine.history.length + 1).padStart(3, '0')}`,
          event: 'Quarantine assignment cancelled',
          at,
          by: actor.fullName,
          note: `${updated.id} · ${reason}`,
        })
        quarantineOverrides.set(updatedQuarantine.id, updatedQuarantine)

        addedDecisions.push({
          id: nextDecisionId(workspace),
          type: 'quarantine',
          outcome: 'quarantine_assignment_cancelled',
          recordId: updatedQuarantine.id,
          targetId: updatedQuarantine.id,
          decidedBy: { id: actor.id, fullName: actor.fullName },
          decidedAt: at,
          note: `${updated.id} cancelled · ${reason}`,
          revision: null,
          divisionId: updatedQuarantine.division.id,
          transition: null,
          actorRole: actor.role,
        })
      }

      recordAssignmentHistoryEntry({
        assignmentId: updated.id,
        estateId: updated.estateId,
        divisionId: updated.divisionId,
        worker: updated.worker ? { ...updated.worker } : null,
        activity: 'cancelled',
        status: 'cancelled',
        occurredAt: at,
        note: reason,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, structuredClone(updated))
    },

    async getFieldworkAssignmentState(signal) {
      signal?.throwIfAborted()
      requireSupervisor()
      return currentFieldworkState()
    },

    async updateFieldworkAssignment(assignmentId, input, meta) {
      const actor = requireSupervisor()
      const fingerprint = JSON.stringify(['updateFieldworkAssignment', assignmentId, meta.expectedVersion, input])
      const replayed = checkReplay<FieldworkAssignmentState>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const index = scopedAssignmentIdentityIndex(assignmentWorkspace)
      const baseRecord = index.get(assignmentId)
      if (!baseRecord) {
        throw new AppError('not_found', 'This assignment could not be uniquely resolved in your estate scope.')
      }
      if (actor.estateIds && !actor.estateIds.includes(baseRecord.estateId) && !baseRecord.estateId.startsWith('demo-')) {
        throw new AppError('not_found', 'This assignment could not be uniquely resolved in your estate scope.')
      }

      const existingOverride = fieldworkOverrides.get(assignmentId)
      const currentStatus = existingOverride?.status ?? baseRecord.status
      const currentVersion = existingOverride?.version ?? baseRecord.version ?? 1

      const lock = assignmentPreWorkLock({
        status: currentStatus,
        kind: baseRecord.kind,
        acceptedAt: baseRecord.acceptedAt,
        submittedAt: baseRecord.submittedAt,
        completedAt: baseRecord.completedAt,
        cancelledAt: existingOverride?.cancelledAt ?? baseRecord.cancelledAt,
        observationIds: baseRecord.observationIds,
      })
      if (lock) {
        throw new AppError('conflict', `${lock} No changes were saved.`)
      }
      if (currentVersion !== meta.expectedVersion) {
        throw new AppError('conflict', 'This assignment changed. Reload before continuing.')
      }

      const problems = fieldworkAssignmentUpdateErrors(input)
      if (Object.keys(problems).length > 0) {
        const [path, message] = Object.entries(problems)[0]
        throw new AppError('validation', message, { details: [{ path, message }] })
      }

      const targetPair = { estateId: input.estateId, divisionId: input.divisionId }
      const allowedPairs = new Set(assignmentWorkspace.scope.map(pairKey))
      if (!allowedPairs.has(pairKey(targetPair))) {
        throw new AppError('forbidden', 'Choose an estate and division within your authorised assignment scope.')
      }

      // Check Restricted Operations on the target division.
      const divisionMeta = assignmentWorkspace.divisions.find(
        (d) => d.estateId === input.estateId && d.divisionId === input.divisionId,
      )
      if (divisionMeta?.operationalStatus === 'restricted' && input.status === 'assigned') {
        throw new AppError(
          'forbidden',
          `${input.divisionId} is under Restricted Operations. Normal field assignments cannot be assigned there; create a Quarantine Assignment instead.`,
        )
      }

      // Resolve eligible worker across draft options and existing assignment workspace workers.
      let resolvedWorker: { id: string; name: string } | null = null
      if (input.fieldWorkerId) {
        const draftMatch = assignmentDraftOptionData.workers.find(
          (w) =>
            w.id === input.fieldWorkerId &&
            w.memberships.some((m) => pairKey(m) === pairKey(targetPair)),
        )
        const workspaceMatch = assignmentWorkspace.assignments.find(
          (a) =>
            a.worker?.id === input.fieldWorkerId &&
            a.estateId === input.estateId &&
            a.divisionId === input.divisionId &&
            allowedPairs.has(pairKey(a)),
        )?.worker

        if (draftMatch) {
          resolvedWorker = { id: draftMatch.id, name: draftMatch.label }
        } else if (workspaceMatch && workspaceMatch.name?.trim()) {
          resolvedWorker = { id: workspaceMatch.id, name: workspaceMatch.name.trim() }
        } else {
          throw new AppError('validation', 'The selected Field Worker is not eligible for this estate and division.')
        }

        if (input.status === 'assigned') {
          // Enforce one active assignment per worker across non-edited records.
          const busyInWorkspace = [...index.values()].find((candidate) => {
            if (!candidate || candidate.id === assignmentId) return false
            const ov = fieldworkOverrides.get(candidate.id)
            const st = ov ? ov.status : candidate.status
            const wk = ov ? ov.worker?.id : candidate.worker?.id
            return wk === input.fieldWorkerId && (st === 'assigned' || st === 'in_progress')
          })
          if (busyInWorkspace) {
            throw new AppError(
              'conflict',
              `${resolvedWorker.name} already has an active assignment (${busyInWorkspace.id}).`,
            )
          }
        }
      }

      const at = now()
      const wasDraft = currentStatus === 'draft'
      const reasonSuffix = input.reason?.trim() ? ` Reason: ${input.reason.trim()}` : ''
      const previousActivity = [...(existingOverride?.activity ?? baseRecord.activity ?? [])]
      const activityLine =
        wasDraft && input.status === 'assigned'
          ? `${at} · Draft assigned to ${resolvedWorker!.name} by ${actor.fullName}.${reasonSuffix}`
          : `${at} · Assignment details updated by ${actor.fullName}${resolvedWorker ? ` (${resolvedWorker.name})` : ' (unassigned)'}.${reasonSuffix}`

      const nextOverride: FieldworkAssignmentState['overrides'][number] = {
        id: assignmentId,
        estateId: input.estateId,
        divisionId: input.divisionId,
        title: input.title.trim(),
        instructions: input.instructions.trim(),
        priority: input.priority,
        dueDate: input.dueDate,
        status: input.status,
        worker: resolvedWorker,
        version: currentVersion + 1,
        updatedAt: at,
        cancelledAt: null,
        taskCategoryId: baseRecord.type === 'task' ? (input.taskCategoryId ?? existingOverride?.taskCategoryId ?? baseRecord.taskCategoryId ?? 'custom') : null,
        taskInputs: baseRecord.type === 'task' ? (input.taskInputs ?? existingOverride?.taskInputs ?? (baseRecord.taskRequirements?.inputs?.map((i) => i.label) ?? [])) : null,
        activity: [...previousActivity, activityLine],
      }
      fieldworkOverrides.set(assignmentId, nextOverride)

      recordAssignmentHistoryEntry({
        assignmentId,
        estateId: nextOverride.estateId,
        divisionId: nextOverride.divisionId,
        worker: nextOverride.worker ? { ...nextOverride.worker } : null,
        activity: wasDraft && input.status === 'assigned' ? 'assigned' : 'updated',
        status: nextOverride.status,
        occurredAt: at,
        note: input.reason?.trim() || `${nextOverride.title} (${nextOverride.status})`,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, currentFieldworkState())
    },

    async removeFieldworkAssignment(assignmentId, input, meta) {
      const actor = requireSupervisor()
      const problems = removeAssignmentErrors(input)
      if (Object.keys(problems).length > 0) {
        const [path, message] = Object.entries(problems)[0]
        throw new AppError('validation', message, { details: [{ path, message }] })
      }
      const reason = input.reason.trim()
      const fingerprint = JSON.stringify(['removeFieldworkAssignment', assignmentId, meta.expectedVersion, reason])
      const replayed = checkReplay<FieldworkAssignmentState>(actor, meta.idempotencyKey, fingerprint)
      if (replayed) return replayed

      const index = scopedAssignmentIdentityIndex(assignmentWorkspace)
      const baseRecord = index.get(assignmentId)
      if (!baseRecord) {
        throw new AppError('not_found', 'This assignment could not be uniquely resolved in your estate scope.')
      }
      if (actor.estateIds && !actor.estateIds.includes(baseRecord.estateId) && !baseRecord.estateId.startsWith('demo-')) {
        throw new AppError('not_found', 'This assignment could not be uniquely resolved in your estate scope.')
      }

      const existingOverride = fieldworkOverrides.get(assignmentId)
      const currentStatus = existingOverride?.status ?? baseRecord.status
      const currentVersion = existingOverride?.version ?? baseRecord.version ?? 1

      const lock = assignmentPreWorkLock({
        status: currentStatus,
        kind: baseRecord.kind,
        acceptedAt: baseRecord.acceptedAt,
        submittedAt: baseRecord.submittedAt,
        completedAt: baseRecord.completedAt,
        cancelledAt: existingOverride?.cancelledAt ?? baseRecord.cancelledAt,
        observationIds: baseRecord.observationIds,
      })
      if (lock) {
        throw new AppError('conflict', `${lock} No changes were saved.`)
      }
      if (currentVersion !== meta.expectedVersion) {
        throw new AppError('conflict', 'This assignment changed. Reload before continuing.')
      }

      const at = now()
      const wasDraft = currentStatus === 'draft'
      const previousActivity = [...(existingOverride?.activity ?? baseRecord.activity ?? [])]
      const currentWorker =
        existingOverride !== undefined
          ? existingOverride.worker
          : baseRecord.worker && baseRecord.worker.name?.trim()
            ? { id: baseRecord.worker.id, name: baseRecord.worker.name.trim() }
            : null

      const nextOverride: FieldworkAssignmentState['overrides'][number] = {
        id: assignmentId,
        estateId: existingOverride?.estateId ?? baseRecord.estateId,
        divisionId: existingOverride?.divisionId ?? baseRecord.divisionId,
        title: existingOverride?.title ?? baseRecord.title,
        instructions: existingOverride?.instructions ?? baseRecord.instructions ?? '',
        priority: (existingOverride?.priority ?? (baseRecord.priority as 'Low' | 'Medium' | 'High' | undefined) ?? 'Medium'),
        dueDate: existingOverride?.dueDate ?? baseRecord.dueDate ?? '2026-12-31',
        status: 'cancelled',
        worker: currentWorker,
        version: currentVersion + 1,
        updatedAt: at,
        cancelledAt: at,
        taskCategoryId: existingOverride?.taskCategoryId ?? baseRecord.taskCategoryId ?? null,
        taskInputs: existingOverride?.taskInputs ?? (baseRecord.taskRequirements?.inputs?.map((i) => i.label) ?? null),
        activity: [
          ...previousActivity,
          `${at} · ${wasDraft ? 'Draft cancelled' : 'Assignment cancelled'} by ${actor.fullName}. Reason: ${reason}`,
        ],
      }
      fieldworkOverrides.set(assignmentId, nextOverride)

      recordAssignmentHistoryEntry({
        assignmentId,
        estateId: nextOverride.estateId,
        divisionId: nextOverride.divisionId,
        worker: nextOverride.worker ? { ...nextOverride.worker } : null,
        activity: 'cancelled',
        status: 'cancelled',
        occurredAt: at,
        note: reason,
      })

      return saveReplay(actor, meta.idempotencyKey, fingerprint, currentFieldworkState())
    },

    async exportList() {
      requireSupervisor()
      return { simulated: true }
    },
  }
}
