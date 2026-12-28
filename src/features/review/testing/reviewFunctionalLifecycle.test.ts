import { describe, expect, it, vi } from 'vitest'
import { isAppError, type HttpClient } from '@/shared/api'
import { fixedClock } from '@/shared/utilities/clock'
import { createReviewUseCases } from '../application/reviewUseCases'
import { FLAG_CATEGORIES, FLAG_REASONS, FLAG_REASON_CATEGORY, defaultFlagCategory } from '../domain/checklist'
import { REVIEW_STATUSES, type ReviewStatus } from '../domain/models'
import {
  WORKFLOW_TRANSITIONS,
  allowedDecisions,
  assignmentPreWorkLock,
  canEndProcess,
  canModifyPreWorkAssignment,
  canStartReview,
  flagErrors,
  formatFlagDecisionNote,
  isObservationArchived,
  quarantineAssignmentErrors,
} from '../domain/rules'
import { createFixtureReviewAdapter, DEFAULT_SUPERVISOR_ACTOR, type FixtureActor } from '../infrastructure/fixtureReviewAdapter'
import { createHttpReviewAdapter } from '../infrastructure/httpReviewAdapter'
import { dashboardWorkspace } from './dashboardWorkspace'

const clock = fixedClock('2026-10-21T10:00:00+05:30')

function setup(actor: FixtureActor | null = DEFAULT_SUPERVISOR_ACTOR) {
  const port = createReviewUseCases(
    createFixtureReviewAdapter({
      clock,
      actor: () => actor,
    }),
  )
  return { port }
}

const meta = (expectedVersion: number, idempotencyKey: string = crypto.randomUUID()) => ({
  expectedVersion,
  idempotencyKey,
})

async function errorKind(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
    return 'ok'
  } catch (error) {
    return isAppError(error) ? error.kind : 'other'
  }
}

describe('Observation Review transition matrix & End Process eligibility', () => {
  it('enforces the approved transitions and makes End Process available after Verify, Flag and Refer to Expert', () => {
    expect(WORKFLOW_TRANSITIONS).toEqual({
      submitted: { startReview: 'in_review' },
      in_review: { verify: 'verified', flag: 'flagged' },
      verified: { refer: 'referred', endProcess: 'history' },
      flagged: { requestCorrection: 'correction_requested', endProcess: 'history' },
      correction_requested: { resubmit: 'resubmitted' },
      resubmitted: { startResubmittedReview: 'in_review' },
      referred: { recordExpertDecision: 'decision', endProcess: 'history' },
      decision: { endProcess: 'history' },
    })

    const offered = (status: ReviewStatus) => ({
      start: canStartReview(status),
      decisions: allowedDecisions(status),
      end: canEndProcess(status, null),
    })

    expect(offered('submitted')).toEqual({ start: true, decisions: [], end: false })
    expect(offered('resubmitted')).toEqual({ start: true, decisions: [], end: false })
    expect(offered('in_review')).toEqual({ start: false, decisions: ['verify', 'flag'], end: false })
    expect(offered('verified')).toEqual({ start: false, decisions: ['refer'], end: true })
    expect(offered('flagged')).toEqual({ start: false, decisions: ['requestCorrection'], end: true })
    expect(offered('referred')).toEqual({ start: false, decisions: [], end: true })
    expect(offered('decision')).toEqual({ start: false, decisions: [], end: true })
    expect(offered('correction_requested')).toEqual({ start: false, decisions: [], end: false })

    for (const status of REVIEW_STATUSES) {
      expect(canEndProcess(status, '2026-10-21T10:00:00+05:30')).toBe(false)
      expect(canEndProcess(status, null, '2026-10-21T10:00:00+05:30')).toBe(false)
    }
    expect(isObservationArchived({ archivedAt: null, processEndedAt: null })).toBe(false)
    expect(isObservationArchived({ archivedAt: '2026-10-21T10:00:00+05:30', processEndedAt: null })).toBe(true)
    expect(isObservationArchived({ archivedAt: null, processEndedAt: '2026-10-21T10:00:00+05:30' })).toBe(true)
  })

  it('completes Claim -> Verify -> End Process and updates queue, archive and decision history consistently', async () => {
    const { port } = setup()
    const initial = await port.getObservationReview('OBS-022')
    expect(initial.observation.reviewStatus).toBe('submitted')
    expect(await errorKind(port.endProcess('OBS-022', { reason: 'Premature' }, meta(initial.version)))).toBe('conflict')

    const claimed = await port.claim('OBS-022')
    expect(claimed.observation.reviewStatus).toBe('in_review')
    expect(await errorKind(port.endProcess('OBS-022', { reason: 'Still in review' }, meta(claimed.version)))).toBe('conflict')

    await port.verify('OBS-022', { note: 'Clear blister blight lesions confirmed' }, meta(claimed.version))
    const verified = await port.getObservationReview('OBS-022')
    expect(verified.observation.reviewStatus).toBe('verified')
    expect(canEndProcess(verified.observation.reviewStatus, verified.observation.processEndedAt)).toBe(true)

    await port.endProcess('OBS-022', { reason: 'Verification finalised' }, meta(verified.version))
    const ended = await port.getObservationReview('OBS-022')
    expect(ended.observation).toMatchObject({
      reviewStatus: 'verified',
      processEndedAt: '2026-10-21T10:00:00+05:30',
      archivedAt: '2026-10-21T10:00:00+05:30',
    })
    // Prevent duplicate completion and all further mutations on archived observations.
    expect(await errorKind(port.endProcess('OBS-022', { reason: 'Duplicate' }, meta(ended.version)))).toBe('conflict')
    expect(await errorKind(port.refer('OBS-022', { expertId: 'USR-005', note: 'Late' }, meta(ended.version)))).toBe('conflict')
    expect(await errorKind(port.claim('OBS-022'))).toBe('conflict')
    expect(await errorKind(port.verify('OBS-022', { note: 'Stale' }, meta(ended.version)))).toBe('conflict')
    expect(await errorKind(port.flag('OBS-022', { reason: 'Other', category: 'Other', explanation: 'Stale', notifyFieldWorker: false }, meta(ended.version)))).toBe('conflict')
    expect(await errorKind(port.requestCorrection('OBS-022', { items: ['Other'], message: 'Stale' }, meta(ended.version)))).toBe('conflict')

    // Historical decision records alone do not archive active observations (e.g., OBS-014 has decisions/is active).
    const activeWithHistory = await port.getObservationReview('OBS-014')
    expect(isObservationArchived(activeWithHistory.observation)).toBe(false)

    const ws = await port.getWorkspace()
    expect(ws.observations.find((o) => o.id === 'OBS-022')?.archivedAt).toBe('2026-10-21T10:00:00+05:30')
    expect(ws.decisions.some((d) => d.targetId === 'OBS-022' && d.outcome === 'verified')).toBe(true)
  })

  it('completes Claim -> Flag -> End Process and keeps End Process unavailable after failed operations', async () => {
    const { port } = setup()
    const claimed = await port.claim('OBS-031')

    // Failed flag validation keeps observation in_review where End Process is unavailable.
    expect(
      await errorKind(
        port.flag('OBS-031', { reason: 'Image quality issue', category: 'Evidence', explanation: '   ', notifyFieldWorker: true }, meta(claimed.version)),
      ),
    ).toBe('validation')
    const afterFailure = await port.getObservationReview('OBS-031')
    expect(afterFailure.observation.reviewStatus).toBe('in_review')
    expect(canEndProcess(afterFailure.observation.reviewStatus, afterFailure.observation.processEndedAt)).toBe(false)

    await port.flag(
      'OBS-031',
      { reason: 'Image quality issue', category: 'Evidence', explanation: 'Blurred leaf focus', notifyFieldWorker: true },
      meta(claimed.version),
    )
    const flagged = await port.getObservationReview('OBS-031')
    expect(flagged.observation.reviewStatus).toBe('flagged')
    expect((await port.getWorkspace()).followUpObservationIds).toContain('OBS-031')
    expect(canEndProcess(flagged.observation.reviewStatus, flagged.observation.processEndedAt)).toBe(true)

    await port.endProcess('OBS-031', { reason: 'Flag recorded and closed' }, meta(flagged.version))
    const ended = await port.getObservationReview('OBS-031')
    expect(ended.observation.reviewStatus).toBe('flagged')
    expect(ended.observation.archivedAt).toBe('2026-10-21T10:00:00+05:30')
    expect((await port.getWorkspace()).followUpObservationIds).not.toContain('OBS-031')
  })

  it('completes Verify -> Refer to Expert -> End Process without fabricating Cases-owned diagnosis data', async () => {
    const { port } = setup()
    const initial = await port.getObservationReview('OBS-015')
    expect(initial.observation.reviewStatus).toBe('verified')

    const referredResult = await port.refer(
      'OBS-015',
      { expertId: 'USR-005', note: 'Please confirm Grey blight severity' },
      meta(initial.version),
    )
    expect(referredResult.referral).toMatchObject({
      id: 'REF-015',
      linkStatus: 'pending_case_link',
      caseId: null,
      caseStatus: null,
      diagnosis: null,
    })

    const referred = await port.getObservationReview('OBS-015')
    expect(referred.observation.reviewStatus).toBe('referred')
    expect(canEndProcess(referred.observation.reviewStatus, referred.observation.processEndedAt)).toBe(true)

    // Cases owns expert diagnosis mutations.
    expect(
      await errorKind(
        port.recordExpertDiagnosis(
          'OBS-015',
          {
            diseaseId: 'DIS-002',
            symptomsConfirmed: 'Patches',
            severity: 'High',
            clinicalFindings: 'Findings',
            reasoning: 'Reasoning',
            recommendedAction: 'Action',
            followUpDescription: '',
            monitoringWindow: '',
            inspectionFocus: '',
            closeCase: false,
          },
          meta(referred.version),
        ),
      ),
    ).toBe('forbidden')

    await port.endProcess('OBS-015', { reason: 'Referral handed off and review completed' }, meta(referred.version))
    const ended = await port.getObservationReview('OBS-015')
    expect(ended.observation.reviewStatus).toBe('referred')
    expect(ended.observation.processEndedAt).toBe('2026-10-21T10:00:00+05:30')
    expect((await port.getWorkspace()).referrals.some((r) => r.id === 'REF-015')).toBe(true)
  })

  it('preserves immutable revisions across Request Correction -> Resubmission -> Approve -> RevisionApplied -> Verify', async () => {
    const { port } = setup()
    const obs004 = await port.getObservationReview('OBS-004')
    const rev1Snapshot = structuredClone(obs004.revisions[0])

    const req = await port.requestCorrection(
      'OBS-004',
      { items: ['Retake a clearer image'], message: 'Retake leaf close-up' },
      meta(obs004.version),
    )
    expect(req.correction).toMatchObject({ id: 'COR-004', status: 'requested', requestedRevision: 2 })
    expect(canEndProcess('correction_requested', null)).toBe(false)

    const resub = await port.simulateResubmission('COR-004', { note: 'Clearer close-up attached', retakePhoto: true }, 1)
    expect(resub.status).toBe('resubmitted')

    await port.approveCorrection('COR-004', { comparedRevisions: true, originalUnchanged: true, note: 'Checked' }, meta(resub.version))
    expect((await port.getObservationReview('OBS-004')).observation.reviewStatus).toBe('resubmitted')

    const applied = await port.simulateRevisionApplied('COR-004', resub.version + 1)
    expect(applied.status).toBe('applied')

    const inReview = await port.getObservationReview('OBS-004')
    expect(inReview.observation.reviewStatus).toBe('in_review')
    expect(inReview.revisions).toHaveLength(2)
    expect(inReview.revisions[0].id).toBe(rev1Snapshot.id)
    expect(inReview.revisions[0].note).toBe(rev1Snapshot.note)
    expect(inReview.revisions[0].photo).toEqual(rev1Snapshot.photo)

    await port.verify('OBS-004', { note: 'Revision 2 verified' }, meta(inReview.version))
    expect((await port.getObservationReview('OBS-004')).observation.reviewStatus).toBe('verified')
  })

  it('enforces idempotency, optimistic version checks, claimant checks, role permissions and estate scope', async () => {
    const { port } = setup()
    const key = 'idem-verify-obs-014'
    const first = await port.verify('OBS-014', { note: 'Checked' }, meta(1, key))
    const replay = await port.verify('OBS-014', { note: 'Checked' }, meta(1, key))
    expect(replay.decision.id).toBe(first.decision.id)
    expect(await errorKind(port.verify('OBS-014', { note: 'Different note' }, meta(1, key)))).toBe('conflict')
    expect(await errorKind(port.verify('OBS-014', { note: 'Stale' }, meta(99)))).toBe('conflict')

    // Unauthenticated, non-Supervisor, and out-of-scope Supervisor guards.
    expect(await errorKind(setup(null).port.claim('OBS-013'))).toBe('unauthorized')
    expect(
      await errorKind(
        setup({ id: 'USR-005', fullName: 'Dr Tara', role: 'DISEASE_EXPERT', status: 'active', estateIds: ['EST-002'] }).port.claim('OBS-013'),
      ),
    ).toBe('forbidden')
    expect(
      await errorKind(
        setup({ id: 'USR-002', fullName: 'Nimal Silva', role: 'SUPERVISOR', status: 'active', estateIds: ['EST-001'] }).port.getObservationReview('OBS-014'),
      ),
    ).toBe('not_found')

    // Claimant restriction: another Supervisor covering EST-002 cannot verify an observation claimed by USR-003.
    expect(
      await errorKind(
        setup({ id: 'USR-099', fullName: 'Other Supervisor', role: 'SUPERVISOR', status: 'active', estateIds: ['EST-002'] }).port.verify('OBS-033', { note: 'Hijack' }, meta(1)),
      ),
    ).toBe('forbidden')
  })
})

describe('Division Operational Quarantine & Quarantine Assignment lifecycle', () => {
  it('quarantines an eligible division, prevents duplicates, creates draft & assigned Quarantine Assignments, and releases cleanly', async () => {
    const { port } = setup()
    // OBS-023 has no expert diagnosis yet -> conflict.
    expect(await errorKind(port.quarantineDivision('OBS-023', { reason: 'No diagnosis' }, meta(0)))).toBe('conflict')
    // Blank reason -> validation.
    expect(await errorKind(port.quarantineDivision('OBS-006', { reason: '   ' }, meta(0)))).toBe('validation')

    const reviewed = await port.quarantineDivision('OBS-006', { reason: 'Confirmed Grey blight outbreak' }, meta(0))
    expect(reviewed.divisionQuarantine).toMatchObject({
      id: 'DQ-001',
      status: 'Active',
      operationalStatus: 'restricted',
      observationId: 'OBS-006',
      caseId: 'CASE-006',
    })

    // Duplicate active quarantine on DIV-006 is prevented.
    expect(await errorKind(port.quarantineDivision('OBS-042', { reason: 'Second quarantine' }, meta(0)))).toBe('conflict')

    const wsRestricted = await port.getWorkspace()
    expect(wsRestricted.divisions.find((d) => d.id === 'DIV-006')?.operationalStatus).toBe('restricted')

    const options = await port.getQuarantineAssignmentOptions!('DQ-001')
    expect(options.workers.map((w) => [w.id, Boolean(w.activeAssignment)])).toEqual([
      ['USR-010', true],
      ['USR-016', false],
    ])

    // Validation & scope/busy-worker guards for Quarantine Assignments.
    expect(
      quarantineAssignmentErrors({
        quarantineId: 'DQ-001',
        estateId: 'EST-002',
        divisionId: 'DIV-006',
        fieldWorkerIds: [],
        title: 'Inspect',
        instructions: 'Instructions',
        objective: '',
        inspectionFocus: ' ',
        monitoringWindow: '',
        priority: 'High',
        dueDate: '2026-10-28',
        status: 'assigned',
        authorised: false,
      }),
    ).toEqual({
      objective: 'Enter the assignment objective',
      inspectionFocus: 'Enter the inspection focus',
      monitoringWindow: 'Enter the monitoring window',
      fieldWorkerIds: 'Select at least one available Field Worker',
      authorised: 'Authorise this Quarantine Assignment to assign it',
    })

    const baseInput = {
      quarantineId: 'DQ-001',
      estateId: 'EST-002',
      divisionId: 'DIV-006',
      title: 'Quarantine inspection · DQ-001 · West Terrace',
      instructions: 'Inspect West Terrace perimeter',
      objective: 'Monitor Grey blight containment',
      inspectionFocus: 'Block C young shoots',
      monitoringWindow: '14 days',
      priority: 'High' as const,
      dueDate: '2026-10-28',
    }

    // Out-of-scope worker (USR-015 belongs to DIV-005, not DIV-006) -> validation.
    expect(
      await errorKind(
        port.createQuarantineAssignments!({ ...baseInput, fieldWorkerIds: ['USR-015'], status: 'assigned', authorised: true }, meta(0)),
      ),
    ).toBe('validation')

    // Busy worker (USR-010 holds ASG-002) -> conflict when assigning.
    expect(
      await errorKind(
        port.createQuarantineAssignments!({ ...baseInput, fieldWorkerIds: ['USR-010'], status: 'assigned', authorised: true }, meta(0)),
      ),
    ).toBe('conflict')

    // Mismatched division -> validation.
    expect(
      await errorKind(
        port.createQuarantineAssignments!({ ...baseInput, divisionId: 'DIV-005', fieldWorkerIds: ['USR-016'], status: 'assigned', authorised: true }, meta(0)),
      ),
    ).toBe('validation')

    // Draft requires no authorisation.
    const [draft] = await port.createQuarantineAssignments!(
      { ...baseInput, fieldWorkerIds: [], status: 'draft', authorised: false },
      meta(0),
    )
    expect(draft).toMatchObject({ id: 'ASG-Q001', status: 'draft', authorisedBy: null })

    // Assigned Quarantine Assignment links worker and quarantine.
    const [assigned] = await port.createQuarantineAssignments!(
      { ...baseInput, fieldWorkerIds: ['USR-016'], status: 'assigned', authorised: true },
      meta(0),
    )
    expect(assigned).toMatchObject({
      id: 'ASG-Q002',
      quarantineId: 'DQ-001',
      divisionId: 'DIV-006',
      status: 'assigned',
      authorisedBy: 'USR-003',
      worker: { id: 'USR-016', name: 'Tharindu Jayasuriya' },
    })

    const createdList = await port.getCreatedQuarantineAssignments!()
    expect(createdList.map((item) => item.id)).toEqual(['ASG-Q001', 'ASG-Q002'])
    expect((await port.getWorkspace()).divisionQuarantines[0].assignments.map((a) => a.id)).toEqual(['ASG-Q001', 'ASG-Q002'])

    // Release division quarantine.
    expect(await errorKind(port.releaseDivisionQuarantine('DQ-001', { reason: ' ' }, meta(0)))).toBe('validation')
    const released = await port.releaseDivisionQuarantine('DQ-001', { reason: 'Containment verified across 14-day window' }, meta(0))
    expect(released).toMatchObject({
      id: 'DQ-001',
      status: 'Released',
      operationalStatus: 'normal',
      release: { by: 'Malini Fernando', reason: 'Containment verified across 14-day window' },
    })
    expect((await port.getWorkspace()).divisions.find((d) => d.id === 'DIV-006')?.operationalStatus).toBe('normal')

    // Duplicate release and post-release quarantine assignment creation are refused.
    expect(await errorKind(port.releaseDivisionQuarantine('DQ-001', { reason: 'Again' }, meta(0)))).toBe('conflict')
    expect(
      await errorKind(
        port.createQuarantineAssignments!({ ...baseInput, fieldWorkerIds: [], status: 'draft', authorised: false }, meta(0)),
      ),
    ).toBe('conflict')
    expect(dashboardWorkspace.divisionQuarantines).toEqual([])
  })
})

describe('Live HTTP Review adapter contract boundaries', () => {
  it('calls verified /v1/reviews/:id/{verify,flag} endpoints when review UUID is resolved and fails closed with contract_pending otherwise', async () => {
    const post = vi.fn(async (path: string) => ({
      review_id: 'ea52127b-1234-4abc-8def-1234567890ab',
      action: path.endsWith('/verify') ? 'verify' : 'flag',
      from_status: 'in_review',
      to_status: path.endsWith('/verify') ? 'verified' : 'flagged',
      version: 2,
      occurred_at: '2026-10-21T10:00:00Z',
      actor_id: 'USR-003',
      reason: 'Confirmed',
    }))
    const http = { get: vi.fn(), post, put: vi.fn(), patch: vi.fn(), delete: vi.fn() } as unknown as HttpClient
    const adapter = createHttpReviewAdapter(http, {
      resolveReviewId: (obsId) => (obsId === 'OBS-014' ? 'ea52127b-1234-4abc-8def-1234567890ab' : undefined),
    })

    const verified = await adapter.verify('OBS-014', { note: 'Confirmed' }, { expectedVersion: 1, idempotencyKey: 'idem-http-1' })
    expect(verified.decision.outcome).toBe('verified')
    expect(post).toHaveBeenCalledWith(
      '/v1/reviews/ea52127b-1234-4abc-8def-1234567890ab/verify',
      { expected_version: 1, reason: 'Confirmed' },
      expect.anything(),
      { idempotencyKey: 'idem-http-1' },
    )

    expect(await errorKind(adapter.endProcess('OBS-014', { reason: 'Done' }, meta(2)))).toBe('contract_pending')
    expect(await errorKind(adapter.refer('OBS-014', { expertId: 'USR-005', note: 'Refer' }, meta(2)))).toBe('contract_pending')
    expect(await errorKind(adapter.quarantineDivision('OBS-006', { reason: 'Quarantine' }, meta(0)))).toBe('contract_pending')
    expect(await errorKind(adapter.releaseDivisionQuarantine('DQ-001', { reason: 'Release' }, meta(0)))).toBe('contract_pending')
    expect(
      await errorKind(
        adapter.createQuarantineAssignments!(
          {
            quarantineId: 'DQ-001',
            estateId: 'EST-002',
            divisionId: 'DIV-006',
            fieldWorkerIds: ['USR-016'],
            title: 'T',
            instructions: 'I',
            objective: 'O',
            inspectionFocus: 'F',
            monitoringWindow: 'W',
            priority: 'High',
            dueDate: '2026-10-28',
            status: 'assigned',
            authorised: true,
          },
          meta(0),
        ),
      ),
    ).toBe('contract_pending')
    expect(
      await errorKind(
        adapter.updateQuarantineAssignment!(
          'ASG-Q001',
          {
            fieldWorkerId: 'USR-016',
            title: 'T',
            instructions: 'I',
            objective: 'O',
            inspectionFocus: 'F',
            monitoringWindow: 'W',
            priority: 'High',
            dueDate: '2026-10-28',
            status: 'assigned',
            authorised: true,
          },
          meta(1),
        ),
      ),
    ).toBe('contract_pending')
    expect(await errorKind(adapter.removeQuarantineAssignment!('ASG-Q001', { reason: 'Cancel' }, meta(1)))).toBe('contract_pending')
    expect(await errorKind(adapter.getFieldworkAssignmentState!())).toBe('contract_pending')
    expect(
      await errorKind(
        adapter.updateFieldworkAssignment!(
          'ASG-A06-DEMO/task:valley',
          {
            estateId: 'demo-creek',
            divisionId: 'valley',
            fieldWorkerId: null,
            title: 'T',
            instructions: 'I',
            priority: 'High',
            dueDate: '2026-10-28',
            status: 'draft',
          },
          meta(1),
        ),
      ),
    ).toBe('contract_pending')
    expect(await errorKind(adapter.removeFieldworkAssignment!('ASG-A06-DEMO/task:valley', { reason: 'Cancel' }, meta(1)))).toBe('contract_pending')
  })
})

describe('Flag Observation reason catalogue & validation rules', () => {
  it('provides 8 meaningful reasons with consistent concern categories, validates Other explanation, and records reason + category in history', async () => {
    expect(FLAG_REASONS).toEqual([
      'Image quality issue',
      'Insufficient evidence',
      'Incorrect disease identification',
      'Incorrect severity assessment',
      'Incorrect location information',
      'Inconsistent observation details',
      'Suspected duplicate observation',
      'Other',
    ])
    expect(FLAG_CATEGORIES).toEqual(['Evidence', 'Diagnosis', 'Location', 'Observation quality', 'Other'])

    for (const reason of FLAG_REASONS) {
      expect(defaultFlagCategory(reason)).toBe(FLAG_REASON_CATEGORY[reason])
      expect(FLAG_CATEGORIES).toContain(defaultFlagCategory(reason))
    }

    expect(
      flagErrors({ reason: '', category: 'Evidence', explanation: 'Note', notifyFieldWorker: true }),
    ).toEqual({ reason: 'Select a reason' })

    expect(
      flagErrors({ reason: 'Unsupported code', category: 'Evidence', explanation: 'Note', notifyFieldWorker: true }),
    ).toEqual({ reason: 'Select a valid flag reason' })

    expect(
      flagErrors({ reason: 'Other', category: 'Other', explanation: '   ', notifyFieldWorker: true }),
    ).toEqual({ explanation: 'Enter an explanation when selecting Other' })

    expect(
      flagErrors({ reason: 'Incorrect disease identification', category: 'Diagnosis', explanation: '   ', notifyFieldWorker: true }),
    ).toEqual({ explanation: 'Add a note explaining the flag before continuing' })

    expect(
      flagErrors({ reason: 'Suspected duplicate observation', category: 'Observation quality', explanation: 'Same coordinates as OBS-013', notifyFieldWorker: false }),
    ).toEqual({})

    expect(
      formatFlagDecisionNote({
        reason: 'Incorrect location information',
        category: 'Location',
        explanation: 'Coordinates fall in East Hills rather than Riverbank',
      }),
    ).toBe('Incorrect location information (Location): Coordinates fall in East Hills rather than Riverbank')

    const { port } = setup()
    const flagged = await port.flag(
      'OBS-014',
      {
        reason: 'Suspected duplicate observation',
        category: 'Observation quality',
        explanation: 'Matches OBS-013 leaf angle and capture timestamp',
        notifyFieldWorker: false,
      },
      meta(1),
    )
    expect(flagged.decision.outcome).toBe('flagged')
    expect(flagged.decision.note).toBe(
      'Suspected duplicate observation (Observation quality): Matches OBS-013 leaf angle and capture timestamp',
    )
    const detail = await port.getObservationReview('OBS-014')
    expect(detail.observation.reviewStatus).toBe('flagged')
    expect(detail.revisions[0].decisions.at(-1)?.note).toContain('Suspected duplicate observation (Observation quality)')
  })
})

describe('Pre-work assignment editing & removal (normal and quarantine assignments)', () => {
  it('enforces the pre-work eligibility matrix across all assignment statuses', () => {
    expect(canModifyPreWorkAssignment({ status: 'draft', kind: 'full' })).toBe(true)
    expect(canModifyPreWorkAssignment({ status: 'assigned', kind: 'full', acceptedAt: null, observationIds: [] })).toBe(true)
    expect(canModifyPreWorkAssignment({ status: 'assigned', kind: 'full', acceptedAt: '2026-10-21T08:00:00Z' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'assigned', kind: 'full', observationIds: ['OBS-014'] })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'in_progress', kind: 'full' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'submitted', kind: 'full' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'completed', kind: 'full' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'cancelled', kind: 'full' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'reassigned', kind: 'full' })).toBe(false)
    expect(canModifyPreWorkAssignment({ status: 'draft', kind: 'summary' })).toBe(false)
    expect(assignmentPreWorkLock({ status: 'in_progress', kind: 'full' })).toContain('started the fieldwork')
    expect(assignmentPreWorkLock({ status: 'submitted', kind: 'full' })).toContain('submitted')
    expect(assignmentPreWorkLock({ status: 'completed', kind: 'full' })).toContain('completed')
  })

  it('edits and removes eligible normal Draft and unstarted Assigned assignments, preserves audit history, and blocks unauthorized/stale/out-of-scope/post-start mutations', async () => {
    const { port } = setup()

    // Edit Draft assignment ASG-A06-DEMO/task:valley
    const afterDraftEdit = await port.updateFieldworkAssignment!(
      'ASG-A06-DEMO/task:valley',
      {
        estateId: 'demo-creek',
        divisionId: 'valley',
        fieldWorkerId: 'draft-demo-worker-sedge',
        title: 'Updated valley drainage check',
        instructions: 'Check lower valley culverts and clear debris.',
        priority: 'Medium',
        dueDate: '2026-12-24',
        status: 'draft',
        taskCategoryId: 'TPL-DRAIN',
        taskInputs: ['Sections cleared', 'Debris removed'],
        reason: 'Refined culvert instructions',
      },
      meta(1),
    )
    const draftOv = afterDraftEdit.overrides.find((o) => o.id === 'ASG-A06-DEMO/task:valley')
    expect(draftOv).toMatchObject({
      id: 'ASG-A06-DEMO/task:valley',
      title: 'Updated valley drainage check',
      priority: 'Medium',
      status: 'draft',
      version: 2,
    })
    expect(afterDraftEdit.historyEntries.some((e) => e.assignmentId === 'ASG-A06-DEMO/task:valley' && e.activity === 'updated')).toBe(true)

    // Stale version rejected (conflict).
    expect(
      await errorKind(
        port.updateFieldworkAssignment!(
          'ASG-A06-DEMO/task:valley',
          {
            estateId: 'demo-creek',
            divisionId: 'valley',
            fieldWorkerId: null,
            title: 'Stale edit',
            instructions: 'Stale',
            priority: 'Low',
            dueDate: '2026-12-25',
            status: 'draft',
          },
          meta(1),
        ),
      ),
    ).toBe('conflict')

    // Edit unstarted Assigned assignment ASG-M02-DEMO/drainage:sibling
    const afterAssignedEdit = await port.updateFieldworkAssignment!(
      'ASG-M02-DEMO/drainage:sibling',
      {
        estateId: 'demo-hill',
        divisionId: 'ridge',
        fieldWorkerId: 'draft-demo-worker-alder',
        title: 'Clear ridge secondary drainage channels',
        instructions: 'Inspect and clear secondary outlets before rainfall.',
        priority: 'High',
        dueDate: '2026-12-20',
        status: 'assigned',
        taskCategoryId: 'TPL-DRAIN',
        taskInputs: ['Length cleared (m)'],
        reason: 'Reallocated to Alder with high priority',
      },
      meta(1),
    )
    expect(afterAssignedEdit.overrides.find((o) => o.id === 'ASG-M02-DEMO/drainage:sibling')).toMatchObject({
      status: 'assigned',
      priority: 'High',
      worker: { id: 'draft-demo-worker-alder', name: 'Demo Worker Alder' },
      version: 2,
    })

    // Remove unstarted Assigned assignment (requires reason; records cancellation and prevents duplicate removal).
    expect(
      await errorKind(port.removeFieldworkAssignment!('ASG-M02-DEMO/drainage:sibling', { reason: '   ' }, meta(2))),
    ).toBe('validation')

    const afterRemove = await port.removeFieldworkAssignment!(
      'ASG-M02-DEMO/drainage:sibling',
      { reason: 'Consolidated into primary ridge drainage survey' },
      meta(2),
    )
    const cancelledOv = afterRemove.overrides.find((o) => o.id === 'ASG-M02-DEMO/drainage:sibling')
    expect(cancelledOv).toMatchObject({ status: 'cancelled', version: 3 })
    expect(afterRemove.historyEntries.some((e) => e.assignmentId === 'ASG-M02-DEMO/drainage:sibling' && e.activity === 'cancelled')).toBe(true)

    // Duplicate removal refused.
    expect(
      await errorKind(port.removeFieldworkAssignment!('ASG-M02-DEMO/drainage:sibling', { reason: 'Again' }, meta(3))),
    ).toBe('conflict')

    // Post-start / Done / Completed assignments cannot be edited or removed.
    for (const lockedId of ['ASG-M02-DEMO/inspection:valley', 'ASG-M02-DEMO/drainage:ridge', 'ASG-M02-DEMO/recent']) {
      expect(await errorKind(port.removeFieldworkAssignment!(lockedId, { reason: 'Attempt' }, meta(1)))).toBe('conflict')
    }

    // Out-of-scope / unknown / unauthorized / non-Supervisor rejected.
    expect(await errorKind(port.removeFieldworkAssignment!('ASG-M02-DEMO/outside', { reason: 'Out' }, meta(1)))).toBe('not_found')
    expect(await errorKind(setup(null).port.removeFieldworkAssignment!('ASG-A06-DEMO/inspection:ridge', { reason: 'Unauth' }, meta(1)))).toBe('unauthorized')
    expect(
      await errorKind(
        setup({ id: 'USR-009', fullName: 'Worker', role: 'FIELD_WORKER', status: 'active' }).port.removeFieldworkAssignment!(
          'ASG-A06-DEMO/inspection:ridge',
          { reason: 'Forbidden' },
          meta(1),
        ),
      ),
    ).toBe('forbidden')
  })

  it('edits and removes eligible Quarantine Assignments while preserving quarantine association, worker availability, and audit history', async () => {
    const { port } = setup()
    await port.quarantineDivision('OBS-006', { reason: 'Confirmed Grey blight outbreak' }, meta(0))

    const [qaDraft] = await port.createQuarantineAssignments!(
      {
        quarantineId: 'DQ-001',
        estateId: 'EST-002',
        divisionId: 'DIV-006',
        fieldWorkerIds: [],
        title: 'Initial quarantine draft',
        instructions: 'Initial instructions',
        objective: 'Initial objective',
        inspectionFocus: 'Initial focus',
        monitoringWindow: '7 days',
        priority: 'Medium',
        dueDate: '2026-10-28',
        status: 'draft',
        authorised: false,
      },
      meta(0),
    )
    expect(qaDraft).toMatchObject({ id: 'ASG-Q001', quarantineId: 'DQ-001', status: 'draft', version: 1 })

    // Edit draft -> assign to USR-016 with authorisation.
    const qaAssigned = await port.updateQuarantineAssignment!(
      'ASG-Q001',
      {
        fieldWorkerId: 'USR-016',
        title: 'Updated quarantine perimeter inspection',
        instructions: 'Inspect all shaded rows along West Terrace boundary.',
        objective: 'Confirm containment perimeter',
        inspectionFocus: 'Shaded boundary shoots',
        monitoringWindow: '14 days',
        priority: 'High',
        dueDate: '2026-10-30',
        status: 'assigned',
        authorised: true,
        reason: 'Authorised and dispatched to Tharindu',
      },
      meta(1),
    )
    expect(qaAssigned).toMatchObject({
      id: 'ASG-Q001',
      quarantineId: 'DQ-001',
      status: 'assigned',
      version: 2,
      priority: 'High',
      worker: { id: 'USR-016', name: 'Tharindu Jayasuriya' },
    })

    // Edit while Assigned before work starts.
    const qaUpdated = await port.updateQuarantineAssignment!(
      'ASG-Q001',
      {
        fieldWorkerId: 'USR-016',
        title: 'Updated quarantine perimeter inspection (revised window)',
        instructions: 'Inspect all shaded rows along West Terrace boundary.',
        objective: 'Confirm containment perimeter',
        inspectionFocus: 'Shaded boundary shoots',
        monitoringWindow: '21 days',
        priority: 'High',
        dueDate: '2026-10-31',
        status: 'assigned',
        authorised: true,
        reason: 'Extended monitoring window to 21 days',
      },
      meta(2),
    )
    expect(qaUpdated.monitoringWindow).toBe('21 days')
    expect(qaUpdated.version).toBe(3)

    // Remove before work starts: cancelled, audit preserved, worker USR-016 freed again, quarantine open count updated.
    const qaRemoved = await port.removeQuarantineAssignment!(
      'ASG-Q001',
      { reason: 'Replaced by updated containment schedule' },
      meta(3),
    )
    expect(qaRemoved).toMatchObject({ id: 'ASG-Q001', quarantineId: 'DQ-001', status: 'cancelled', version: 4 })

    // Worker USR-016 is free again after cancellation!
    const optionsAfterCancel = await port.getQuarantineAssignmentOptions!('DQ-001')
    expect(optionsAfterCancel.workers.find((w) => w.id === 'USR-016')?.activeAssignment).toBeNull()

    // Audit history in quarantine record and assignment history preserved.
    const ws = await port.getWorkspace()
    const dq = ws.divisionQuarantines.find((d) => d.id === 'DQ-001')!
    expect(dq.history.map((h) => h.event)).toContain('Quarantine assignment cancelled')
    const fwState = await port.getFieldworkAssignmentState!()
    expect(fwState.historyEntries.filter((e) => e.assignmentId === 'ASG-Q001').map((e) => e.activity)).toEqual([
      'created',
      'assigned',
      'updated',
      'cancelled',
    ])
  })
})
