import { describe, expect, it } from 'vitest'
import { AppError } from '@/shared/api'
import { REVIEW_STATUSES } from '../domain/models'
import { dashboardWorkspace } from './dashboardWorkspace'
import { getObservationReviewFixture } from './observationDetailsFixture'

const workspaceBeforeReads = structuredClone(dashboardWorkspace)

function readAllDetails() {
  return Promise.all(dashboardWorkspace.observations.map(({ id }) => getObservationReviewFixture(id)))
}

describe('Observation Review detail fixture', () => {
  it('returns all 15 observation IDs with their exact workspace summaries', async () => {
    const details = await readAllDetails()

    expect(details).toHaveLength(15)
    expect(details.map(({ observation }) => observation)).toEqual(workspaceBeforeReads.observations)
  })

  it('preserves each of the eight existing presentation statuses', async () => {
    const details = await readAllDetails()

    expect(new Set(details.map(({ observation }) => observation.reviewStatus))).toEqual(new Set(REVIEW_STATUSES))
    expect(REVIEW_STATUSES).toHaveLength(8)
  })

  it.each(['OBS-999', '', ' OBS-005 ', '../OBS-005', '__proto__'])('returns a typed not-found error for %j', async (id) => {
    const read = getObservationReviewFixture(id)

    await expect(read).rejects.toBeInstanceOf(AppError)
    await expect(read).rejects.toMatchObject({ kind: 'not_found' })
  })

  it('returns equivalent detached data on repeated reads', async () => {
    const first = await getObservationReviewFixture('OBS-005')
    const second = await getObservationReviewFixture('OBS-005')

    expect(second).toEqual(first)
    expect(second).not.toBe(first)
    expect(second.observation).not.toBe(dashboardWorkspace.observations.find(({ id }) => id === 'OBS-005'))
    expect(second.observation.division).not.toBe(first.observation.division)
    expect(second.revisions[0].photo).not.toBe(first.revisions[0].photo)
    expect(second.requests[0].items).not.toBe(first.requests[0].items)
  })

  it('keeps subsequent detail reads and the source workspace intact after a caller edits a result', async () => {
    const before = await getObservationReviewFixture('OBS-005')
    const editable = await getObservationReviewFixture('OBS-005')

    editable.observation.division.name = 'Changed by test'
    editable.observation.reviewStatus = 'verified'
    editable.requests[0].status = 'applied'
    editable.requests[0].items.push('Changed by test')
    editable.revisions[0].symptoms.length = 0
    editable.revisions[0].decisions.length = 0
    editable.revisions[1].note = 'Changed by test'
    editable.history.length = 0

    expect(await getObservationReviewFixture('OBS-005')).toEqual(before)
    expect(dashboardWorkspace).toEqual(workspaceBeforeReads)
  })

  it('leaves the workspace and linked correction and referral data unchanged on read', async () => {
    await readAllDetails()

    expect(dashboardWorkspace).toEqual(workspaceBeforeReads)
    expect(dashboardWorkspace.corrections.find(({ id }) => id === 'COR-005')).toMatchObject({
      status: 'resubmitted', approvedAt: null, appliedAt: null, appliedRevision: null,
    })
    expect(dashboardWorkspace.corrections.find(({ id }) => id === 'COR-041')).toMatchObject({ status: 'requested' })
  })

  it('preserves the two submitted OBS-005 snapshots without marking either as effective', async () => {
    const detail = await getObservationReviewFixture('OBS-005')
    const [original, corrected] = detail.revisions

    expect(detail.observation).toMatchObject({ reviewStatus: 'resubmitted', revisionNumber: 2 })
    expect(detail.correctionId).toBe('COR-005')
    expect(detail.requests).toMatchObject([{ correctionId: 'COR-005', status: 'resubmitted', onRevision: 1, requestedRevision: 2 }])
    expect(detail.revisions).toHaveLength(2)
    expect(original).toMatchObject({
      id: 'OBSR-005-1', number: 1, submittedAt: '2026-10-06T15:05:00+05:30', correctionId: null,
      note: 'Synthetic field note for observation OBS-005; not a real diagnosis.',
    })
    expect(corrected).toMatchObject({
      id: 'OBSR-005-2', number: 2, submittedAt: '2026-10-20T09:00:00+05:30', correctionId: 'COR-005',
      note: 'Updated synthetic symptom description', statusLabel: 'Resubmitted',
    })
    expect(original.photo).toEqual({
      imageId: 'IMG-005', altText: 'Synthetic tea leaf evidence placeholder for OBS-005, revision 1',
    })
    expect(corrected.photo).toEqual({
      imageId: 'IMG-005', altText: 'Synthetic tea leaf evidence placeholder for OBS-005, revision 2',
    })
    expect(corrected.symptoms).toEqual(original.symptoms)
    expect(corrected.symptoms).not.toBe(original.symptoms)
    expect(detail.fieldNote).toBe(corrected.note)
    expect(detail).not.toHaveProperty('effectiveRevisionId')
    expect(detail.revisions.map(({ statusLabel }) => statusLabel)).toEqual(['Correction requested', 'Resubmitted'])
  })

  it('keeps stable and unique revision IDs for each observation', async () => {
    const first = await readAllDetails()
    const second = await readAllDetails()

    expect(second.map(({ revisions }) => revisions.map(({ id }) => id)))
      .toEqual(first.map(({ revisions }) => revisions.map(({ id }) => id)))
    for (const { observation, revisions } of first) {
      expect(new Set(revisions.map(({ id }) => id)).size).toBe(revisions.length)
      expect(revisions.every(({ observationId }) => observationId === observation.id)).toBe(true)
    }
  })

  it('retains recorded decisions on the original revision and never copies them to a correction', async () => {
    const details = await readAllDetails()
    const decisions = details.flatMap(({ revisions }) => revisions.flatMap((revision) =>
      revision.decisions.map(({ id }) => [id, revision.id]),
    ))

    expect(decisions.sort()).toEqual([
      ['DEC-001', 'OBSR-040-1'], ['DEC-002', 'OBSR-041-1'], ['DEC-003', 'OBSR-042-1'],
      ['DEC-004', 'OBSR-023-1'], ['DEC-005', 'OBSR-004-1'], ['DEC-006', 'OBSR-024-1'],
      ['DEC-007', 'OBSR-005-1'], ['DEC-008', 'OBSR-006-1'], ['DEC-009', 'OBSR-032-1'],
      ['DEC-010', 'OBSR-015-1'],
    ])
    const corrected = await getObservationReviewFixture('OBS-005')
    expect(corrected.revisions[1].decisions).toEqual([])
    expect(corrected.history.map(({ id }) => id)).toEqual(['submitted', 'claimed', 'DEC-007', 'OBSR-005-2'])
    expect(corrected.history.find(({ id }) => id === 'DEC-007')?.detail).toBe('Revision 1 · OBSR-005-1')
  })

  it('represents missing evidence and an original-only submission without inventing history', async () => {
    const detail = await getObservationReviewFixture('OBS-013')

    expect(detail.evidence).toBeNull()
    expect(detail.symptoms).toEqual([])
    expect(detail.fieldNote).toBeNull()
    expect(detail.revisions).toMatchObject([{ id: 'OBSR-013-1', number: 1, photo: null, decisions: [] }])
    expect(detail.history.map(({ id }) => id)).toEqual(['submitted'])
  })

  it('preserves the source-backed OBS-014 evidence', async () => {
    const inReview = await getObservationReviewFixture('OBS-014')
    expect(inReview.evidence).toMatchObject({ imageId: 'IMG-014', imageSource: { kind: 'synthetic_illustration', sourceUrl: null } })
  })

  it.each([
    ['OBS-006', 'REF-006', 'CASE-006', '2026-10-07T15:00:00+05:30'],
    ['OBS-042', 'REF-042', 'CASE-042', '2026-10-05'],
  ])('retains the source diagnosis and summary for %s', async (observationId, referralId, caseId, diagnosedAt) => {
    const detail = await getObservationReviewFixture(observationId)
    const expert = 'Dr Tara Wijesinghe'
    const statement = 'Expert-reviewed demo diagnosis; not machine-generated'

    expect(detail.referral).toEqual({ id: referralId, caseId, expert })
    expect(detail.expertDecision).toEqual({
      referralId, caseId, expert, disease: 'Grey blight (DIS-002)', statement, decidedAt: diagnosedAt,
    })
    expect(detail.expertDiagnosis).toEqual({
      observationId, referralId, caseId, expert, diagnosedAt,
      estate: { id: detail.observation.estate.id, name: detail.observation.estate.name },
      division: { id: detail.observation.division.id, name: detail.observation.division.name },
      disease: { id: 'DIS-002', name: 'Grey blight' },
      caseStatus: 'Diagnosed', closedAt: null, catalogVersion: null,
      symptomsConfirmed: '', severity: null, clinicalFindings: statement,
      reasoning: '', recommendedAction: '', followUpDescription: '', monitoringWindow: '', inspectionFocus: '',
    })
    expect(detail.expertDiagnosis?.disease).not.toBe(
      dashboardWorkspace.referrals.find(({ id }) => id === referralId)?.diagnosis?.disease,
    )
  })

  it('leaves OBS-023 linked to its case while awaiting diagnosis', async () => {
    const detail = await getObservationReviewFixture('OBS-023')
    expect(detail.referral).toMatchObject({ id: 'REF-023', caseId: 'CASE-023' })
    expect(detail.expertDecision).toBeNull()
    expect(detail.expertDiagnosis).toBeNull()
    expect(dashboardWorkspace.referrals.find(({ id }) => id === 'REF-023')?.caseStatus).toBe('awaiting_diagnosis')
  })

  it('keeps only source-backed history and preserves the recorded claims', async () => {
    const details = await readAllDetails()
    const claims = []
    for (const { observation, history, revisions } of details) {
      const recordedClaim = history.find(({ id }) => id === 'claimed')
      if (recordedClaim) {
        expect(recordedClaim).toMatchObject({
          title: 'Claimed for review', by: 'Malini Fernando', detail: null, state: 'done',
        })
        claims.push([observation.id, recordedClaim.at])
      }
      expect(history.map(({ id }) => id)).toEqual([
        'submitted',
        ...(recordedClaim ? ['claimed'] : []),
        ...revisions.flatMap(({ decisions }) => decisions.map(({ id }) => id)),
        ...revisions.slice(1).map(({ id }) => id),
      ])
      expect(history.every(({ state }) => state === 'done')).toBe(true)
    }
    expect(claims).toEqual([
      ['OBS-004', '2026-10-05'], ['OBS-005', '2026-10-06'], ['OBS-006', '2026-10-07'],
      ['OBS-014', '2026-10-15'], ['OBS-015', '2026-10-16'], ['OBS-023', '2026-10-05'],
      ['OBS-024', '2026-10-06'], ['OBS-032', '2026-10-14'], ['OBS-033', '2026-10-15'],
      ['OBS-040', '2026-10-03'], ['OBS-041', '2026-10-04'], ['OBS-042', '2026-10-05'],
    ])
  })

  it('honors an aborted signal before looking up a record and accepts a live signal', async () => {
    const controller = new AbortController()
    await expect(getObservationReviewFixture('OBS-005', controller.signal)).resolves.toMatchObject({ reviewId: 'REV-005' })

    controller.abort()
    await expect(getObservationReviewFixture('OBS-005', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    await expect(getObservationReviewFixture('OBS-999', controller.signal)).rejects.toBe(controller.signal.reason)
  })
})
