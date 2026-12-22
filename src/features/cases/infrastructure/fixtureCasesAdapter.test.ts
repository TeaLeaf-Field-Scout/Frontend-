import { beforeEach, describe, expect, it } from 'vitest'
import { createFixtureCasesAdapter } from './fixtureCasesAdapter'
import {
  readFixtureCasesWorkspace,
  resetFixtureCasesWorkspace,
  writeFixtureCasesWorkspace,
} from './fixtureCasesPersistence'

describe('FixtureCasesAdapter', () => {
  let adapter: ReturnType<typeof createFixtureCasesAdapter>

  beforeEach(() => {
    resetFixtureCasesWorkspace()
    adapter = createFixtureCasesAdapter()
  })

  it('loads the realistic initial seed data', async () => {
    const workspace = await adapter.getWorkspace()

    expect(workspace.cases.length).toBe(5)
    expect(workspace.pendingReferrals.length).toBe(1)
    expect(workspace.diseases.length).toBe(4)

    expect(workspace.kpi).toEqual({
      totalCases: 5,
      pendingLinkCount: 1,
      awaitingDiagnosisCount: 3,
      diagnosedCount: 2,
      closedCount: 0,
    })

    expect(workspace.pendingReferrals[0].referralId).toBe('REF-014')
  })

  it('links pending referral REF-014 and creates CASE-014', async () => {
    const newCase = await adapter.linkPendingReferral('REF-014' as never, {
      idempotencyKey: 'test-link-014',
    })

    expect(newCase.id).toBe('CASE-014')
    expect(newCase.status).toBe('awaiting_diagnosis')
    expect(newCase.estateId).toBe('EST-002')

    const workspace = await adapter.getWorkspace()

    expect(workspace.pendingReferrals[0].status).toBe('linked')
    expect(workspace.kpi.totalCases).toBe(6)
    expect(workspace.kpi.pendingLinkCount).toBe(0)
  })

  it('records a diagnosis using the active catalog version', async () => {
    const diagnosedCase = await adapter.recordDiagnosis({
      caseId: 'CASE-011' as never,
      diseaseId: 'DIS-001' as never,
      severity: 'Moderate',
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Visible leaf spots were observed.',
      recommendedAction: 'Follow approved expert guidance.',
      idempotencyKey: 'test-diagnosis-011',
      expectedVersion: 1,
    })

    expect(diagnosedCase.status).toBe('diagnosed')
    expect(diagnosedCase.version).toBe(2)
    expect(diagnosedCase.diagnosis?.catalogVersion).toBe(2)
    expect(diagnosedCase.diagnosis?.diseaseRevisionId).toBe('REV-001')
  })

  it('rejects diagnosis when the expected case version is outdated', async () => {
    await expect(
      adapter.recordDiagnosis({
        caseId: 'CASE-011' as never,
        diseaseId: 'DIS-001' as never,
        severity: 'Moderate',
        confirmedSymptomIds: ['SYM-001'],
        clinicalFindings: 'Visible leaf spots.',
        recommendedAction: 'Follow approved guidance.',
        idempotencyKey: 'test-conflict',
        expectedVersion: 99,
      }),
    ).rejects.toThrow('Version conflict')
  })

  it('rejects diagnosis for an inactive disease', async () => {
    await adapter.deactivateDisease({
      diseaseId: 'DIS-001' as never,
      idempotencyKey: 'test-deactivate',
    })

    await expect(
      adapter.recordDiagnosis({
        caseId: 'CASE-011' as never,
        diseaseId: 'DIS-001' as never,
        severity: 'Moderate',
        confirmedSymptomIds: ['SYM-001'],
        clinicalFindings: 'Visible leaf spots.',
        recommendedAction: 'Follow approved guidance.',
        idempotencyKey: 'test-inactive',
        expectedVersion: 1,
      }),
    ).rejects.toThrow('Active disease not found')
  })

  it('saves and publishes Catalog v3 while demoting v2 and keeping old diagnoses pinned to v2', async () => {
    const workspace = await adapter.getWorkspace()
    const disease = workspace.diseases.find((item) => item.id === 'DIS-001')!

    await adapter.saveCatalogDraft({
      diseaseId: 'DIS-001' as never,
      name: 'Blister blight - Updated',
      summary: 'Updated disease information for Catalog v3.',
      symptoms: disease.symptoms,
      referenceImages: disease.referenceImages,
      idempotencyKey: 'test-save-catalog-v3',
      expectedVersion: disease.activeRevision.versionNumber,
    })

    const savedWorkspace = await adapter.getWorkspace()

    expect(
      savedWorkspace.catalogVersions.some(
        (version) => version.versionNumber === 3 && version.status === 'Draft',
      ),
    ).toBe(true)

    const publishedWorkspace = await adapter.publishCatalogVersion({
      versionNumber: 3,
      releaseNotes: 'Catalog v3 updates.',
      idempotencyKey: 'test-publish-catalog-v3',
    })

    expect(
      publishedWorkspace.catalogVersions.find((version) => version.versionNumber === 3)?.status,
    ).toBe('Active')

    expect(
      publishedWorkspace.catalogVersions.find((version) => version.versionNumber === 2)?.status,
    ).toBe('Published')

    expect(
      publishedWorkspace.diseases.find((item) => item.id === 'DIS-001')?.activeRevision.versionNumber,
    ).toBe(3)

    expect(
      publishedWorkspace.cases.find((item) => item.id === 'CASE-006')?.diagnosis?.catalogVersion,
    ).toBe(2)

    expect(
      publishedWorkspace.cases.find((item) => item.id === 'CASE-042')?.diagnosis?.catalogVersion,
    ).toBe(2)
  })

  it('deactivates a disease successfully', async () => {
    const deactivatedDisease = await adapter.deactivateDisease({
      diseaseId: 'DIS-004' as never,
      idempotencyKey: 'test-deactivate-004',
    })

    expect(deactivatedDisease.status).toBe('inactive')

    const workspace = await adapter.getWorkspace()

    expect(workspace.diseases.find((item) => item.id === 'DIS-004')?.status).toBe('inactive')
  })

  it('closes a diagnosed case successfully', async () => {
    const closedCase = await adapter.closeCase('CASE-006' as never, {
      idempotencyKey: 'test-close-006',
      expectedVersion: 2,
    })

    expect(closedCase.status).toBe('closed')
    expect(closedCase.version).toBe(3)

    const workspace = await adapter.getWorkspace()

    expect(workspace.kpi.closedCount).toBe(1)
    expect(workspace.kpi.diagnosedCount).toBe(1)
  })

  it('resets the saved fixture workspace', async () => {
    await adapter.getWorkspace()

    expect(readFixtureCasesWorkspace()).not.toBeNull()

    resetFixtureCasesWorkspace()

    expect(readFixtureCasesWorkspace()).toBeNull()
  })

  it('rejects access to an estate outside the allowed scope', async () => {
    const workspace = await adapter.getWorkspace()

    const unauthorizedWorkspace = {
      ...workspace,
      cases: workspace.cases.map((caseRecord) =>
        caseRecord.id === 'CASE-011'
          ? { ...caseRecord, estateId: 'EST-999' as never }
          : caseRecord,
      ),
    }

    writeFixtureCasesWorkspace(unauthorizedWorkspace)

    await expect(adapter.getCase('CASE-011' as never)).rejects.toThrow('Estate access denied')
  })
})
