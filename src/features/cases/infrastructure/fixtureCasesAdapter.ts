import { AppError } from '@/shared/api'
import type { CaseId, DiseaseId, ReferralId, UserId } from '@/shared/types'

import type {
  CaseRecord,
  CasesWorkspace,
  CatalogDiseaseDetail,
  DeactivateCatalogDiseaseInput,
  PublishCatalogVersionInput,
  RecordCaseDiagnosisInput,
  SaveCatalogDraftInput,
  SendAiAdvisoryPromptInput,
  CaseDecisionMeta,
} from '../domain/models'

import type {
  AiAdvisoryResponse,
  CaseExportKind,
  CasesPort,
} from '../application/ports'

import {
  readFixtureCasesWorkspace,
  writeFixtureCasesWorkspace,
} from './fixtureCasesPersistence'

import { createInitialCasesWorkspace } from './fixtureCasesSeed'

const CURRENT_USER = 'USR-005' as UserId

const ALLOWED_ESTATES = new Set(['EST-001', 'EST-002'])

function assertEstateScope(estateId: string): void {
  if (!ALLOWED_ESTATES.has(estateId)) {
    throw new AppError('forbidden', `Estate access denied: ${estateId}`)
  }
}

function assertExpectedVersion(
  currentVersion: number,
  meta: CaseDecisionMeta,
): void {
  if (
    meta.expectedVersion !== undefined &&
    meta.expectedVersion !== currentVersion
  ) {
    throw new AppError('conflict', 'Version conflict. Please refresh and try again.')
  }
}

function calculateKpis(
  workspace: CasesWorkspace,
): CasesWorkspace['kpi'] {
  return {
    totalCases: workspace.cases.length,
    pendingLinkCount: workspace.pendingReferrals.filter(
      (item) => item.status === 'pending_case_link',
    ).length,
    awaitingDiagnosisCount: workspace.cases.filter(
      (item) => item.status === 'awaiting_diagnosis',
    ).length,
    diagnosedCount: workspace.cases.filter(
      (item) => item.status === 'diagnosed',
    ).length,
    closedCount: workspace.cases.filter(
      (item) => item.status === 'closed',
    ).length,
  }
}

export class FixtureCasesAdapter implements CasesPort {
  private loadWorkspace(): CasesWorkspace {
    return (
      readFixtureCasesWorkspace() ??
      createInitialCasesWorkspace()
    )
  }

  private saveWorkspace(workspace: CasesWorkspace): void {
    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      kpi: calculateKpis(workspace),
    }

    writeFixtureCasesWorkspace(updatedWorkspace)
  }

  async getWorkspace(): Promise<CasesWorkspace> {
    const workspace = readFixtureCasesWorkspace()

    if (workspace) {
      return workspace
    }

    const initialWorkspace = createInitialCasesWorkspace()

    writeFixtureCasesWorkspace(initialWorkspace)

    return initialWorkspace
  }

  async getCase(
    caseOrReferralId: string,
  ): Promise<CaseRecord> {
    const workspace = this.loadWorkspace()

    const caseRecord = workspace.cases.find(
      (item) =>
        item.id === caseOrReferralId ||
        item.referralId === caseOrReferralId,
    )

    if (!caseRecord) {
      throw new AppError('not_found', `Case not found: ${caseOrReferralId}`)
    }

    assertEstateScope(caseRecord.estateId)

    return caseRecord
  }

  async getDisease(
    diseaseId: DiseaseId,
  ): Promise<CatalogDiseaseDetail> {
    const workspace = this.loadWorkspace()

    const disease = workspace.diseases.find(
      (item) => item.id === diseaseId,
    )

    if (!disease) {
      throw new AppError('not_found', `Disease not found: ${diseaseId}`)
    }

    return disease
  }

  async linkPendingReferral(
    referralId: ReferralId,
    meta: CaseDecisionMeta,
  ): Promise<CaseRecord> {
    void meta

    const workspace = this.loadWorkspace()

    const referral = workspace.pendingReferrals.find(
      (item) => item.referralId === referralId,
    )

    if (!referral || referral.status !== 'pending_case_link') {
      throw new AppError('not_found', `Pending referral not found: ${referralId}`)
    }

    assertEstateScope(referral.estateId)

    const now = new Date().toISOString()

    const newCase: CaseRecord = {
      id: `CASE-${referral.referralId.slice(-3)}` as CaseId,
      referralId: referral.referralId,
      observationId: referral.observationId,
      estateId: referral.estateId,
      divisionId: referral.divisionId,
      status: 'awaiting_diagnosis',
      version: 1,
      suspectedDiseaseId: referral.suspectedDiseaseId,
      timeline: [
        {
          id: `Event-${referral.referralId}`,
          type: 'case_created',
          occurredAt: now,
          actorId: CURRENT_USER,
          summary: 'Case created from pending referral.',
        },
        {
          id: `LINK-${referral.referralId}`,
          type: 'referral_linked',
          occurredAt: now,
          actorId: CURRENT_USER,
          summary: 'Referral linked to case.',
        },
      ],
    }

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      cases: [...workspace.cases, newCase],
      pendingReferrals: workspace.pendingReferrals.map((item) =>
        item.referralId === referralId
          ? { ...item, status: 'linked' }
          : item,
      ),
    }

    this.saveWorkspace(updatedWorkspace)

    return newCase
  }

  async recordDiagnosis(
    input: RecordCaseDiagnosisInput,
  ): Promise<CaseRecord> {
    const workspace = this.loadWorkspace()

    const caseRecord = workspace.cases.find(
      (item) => item.id === input.caseId,
    )

    if (!caseRecord) {
      throw new AppError('not_found', `Case not found: ${input.caseId}`)
    }

    assertEstateScope(caseRecord.estateId)
    assertExpectedVersion(caseRecord.version, input)

    const disease = workspace.diseases.find(
      (item) => item.id === input.diseaseId,
    )

    if (!disease || disease.status !== 'active') {
      throw new AppError('validation', `Active disease not found: ${input.diseaseId}`)
    }

    if (caseRecord.status !== 'awaiting_diagnosis') {
      throw new AppError('conflict', 'Case is not awaiting diagnosis.')
    }

    if (!input.clinicalFindings.trim()) {
      throw new AppError('validation', 'Clinical findings are required.')
    }

    const now = new Date().toISOString()

    const diagnosis = {
      id: `DIAG-${caseRecord.id}`,
      diseaseId: input.diseaseId,
      catalogVersion: Math.max(
        1,
        ...workspace.catalogVersions
          .filter(
            (item) =>
              item.status === 'Active' ||
              item.status === 'Published',
          )
          .map((item) => item.versionNumber),
      ),
      diseaseRevisionId: disease.activeRevision.revisionId,
      severity: input.severity,
      confirmedSymptomIds: input.confirmedSymptomIds,
      clinicalFindings: input.clinicalFindings,
      recommendedAction: input.recommendedAction,
      recordedBy: CURRENT_USER,
      recordedAt: now,
    }

    const updatedCase: CaseRecord = {
      ...caseRecord,
      status: 'diagnosed',
      version: caseRecord.version + 1,
      diagnosis,
      followUpPlan: input.followUpPlan,
      timeline: [
        ...caseRecord.timeline,
        {
          id: `DIAG-EVENT-${caseRecord.id}`,
          type: 'diagnosis_recorded',
          occurredAt: now,
          actorId: CURRENT_USER,
          summary: 'Diagnosis recorded by expert.',
        },
      ],
    }

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      cases: workspace.cases.map((item) =>
        item.id === caseRecord.id ? updatedCase : item,
      ),
    }

    this.saveWorkspace(updatedWorkspace)

    return updatedCase
  }

  async closeCase(
    caseId: CaseId,
    meta: CaseDecisionMeta,
  ): Promise<CaseRecord> {
    const workspace = this.loadWorkspace()

    const caseRecord = workspace.cases.find(
      (item) => item.id === caseId,
    )

    if (!caseRecord) {
      throw new AppError('not_found', `Case not found: ${caseId}`)
    }

    assertEstateScope(caseRecord.estateId)
    assertExpectedVersion(caseRecord.version, meta)

    if (caseRecord.status !== 'diagnosed' || !caseRecord.diagnosis) {
      throw new AppError('conflict', 'Only diagnosed cases can be closed.')
    }

    const now = new Date().toISOString()

    const updatedCase: CaseRecord = {
      ...caseRecord,
      status: 'closed',
      version: caseRecord.version + 1,
      timeline: [
        ...caseRecord.timeline,
        {
          id: `CLOSE-EVENT-${caseId}`,
          type: 'case_closed',
          occurredAt: now,
          actorId: CURRENT_USER,
          summary: 'Case closed by expert.',
        },
      ],
    }

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      cases: workspace.cases.map((item) =>
        item.id === caseId ? updatedCase : item,
      ),
    }

    this.saveWorkspace(updatedWorkspace)

    return updatedCase
  }


  async saveCatalogDraft(
    input: SaveCatalogDraftInput,
  ): Promise<CatalogDiseaseDetail> {
    const workspace = this.loadWorkspace()

    const disease = workspace.diseases.find(
      (item) => item.id === input.diseaseId,
    )

    if (!disease) {
      throw new AppError('not_found', `Disease not found: ${input.diseaseId}`)
    }

    assertExpectedVersion(
      disease.activeRevision.versionNumber,
      input,
    )

    const nextVersion = disease.activeRevision.versionNumber + 1

    const draftRevision = {
      revisionId: `REV-${input.diseaseId}-${Date.now()}`,
      versionNumber: nextVersion,
      name: input.name,
      summary: input.summary,
      symptoms: input.symptoms,
      referenceImages: input.referenceImages,
      updatedAt: new Date().toISOString(),
      updatedBy: CURRENT_USER,
    }

    const updatedDisease: CatalogDiseaseDetail = {
      ...disease,
      draftRevision,
    }

    const existingDraft = workspace.catalogVersions.find(
      (item) => item.status === 'Draft',
    )

    const updatedCatalogVersions = existingDraft
      ? workspace.catalogVersions
      : [
        ...workspace.catalogVersions,
        {
          id: `CAT-${nextVersion}`,
          versionNumber: nextVersion,
          status: 'Draft' as const,
        },
      ]

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      catalogVersions: updatedCatalogVersions,
      diseases: workspace.diseases.map((item) =>
        item.id === input.diseaseId ? updatedDisease : item,
      ),
    }

    this.saveWorkspace(updatedWorkspace)

    return updatedDisease
  }

  async publishCatalogVersion(
    input: PublishCatalogVersionInput,
  ): Promise<CasesWorkspace> {
    const workspace = this.loadWorkspace()

    const draftVersion = workspace.catalogVersions.find(
      (item) => item.status === 'Draft',
    )

    if (!draftVersion) {
      throw new AppError('conflict', 'No catalog draft is available to publish.')
    }

    if (input.versionNumber !== draftVersion.versionNumber) {
      throw new AppError('conflict', 'Catalog version does not match the saved draft.')
    }

    const updatedDiseases = workspace.diseases.map((disease) => {
      if (!disease.draftRevision) {
        return disease
      }

      return {
        ...disease,
        activeRevision: disease.draftRevision,
        draftRevision: undefined,
        name: disease.draftRevision.name,
        symptoms: disease.draftRevision.symptoms,
        referenceImages: disease.draftRevision.referenceImages,
        status: 'active' as const,
      }
    })

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      catalogVersions: workspace.catalogVersions.map((version) => {
        if (version.status === 'Draft') {
          return {
            ...version,
            versionNumber: input.versionNumber,
            status: 'Active' as const,
            releaseNotes: input.releaseNotes,
            publishedAt: new Date().toISOString(),
          }
        }

        if (version.status === 'Active') {
          return {
            ...version,
            status: 'Published' as const,
          }
        }

        return version
      }),
      diseases: updatedDiseases,
    }

    this.saveWorkspace(updatedWorkspace)

    return {
      ...updatedWorkspace,
      kpi: calculateKpis(updatedWorkspace),
    }
  }


  async deactivateDisease(
    input: DeactivateCatalogDiseaseInput,
  ): Promise<CatalogDiseaseDetail> {
    const workspace = this.loadWorkspace()

    const disease = workspace.diseases.find(
      (item) => item.id === input.diseaseId,
    )

    if (!disease) {
      throw new AppError('not_found', `Disease not found: ${input.diseaseId}`)
    }

    assertExpectedVersion(
      disease.activeRevision.versionNumber,
      input,
    )

    if (disease.status !== 'active') {
      throw new AppError('conflict', 'Only active diseases can be deactivated.')
    }

    const updatedDisease: CatalogDiseaseDetail = {
      ...disease,
      status: 'inactive',
    }

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      diseases: workspace.diseases.map((item) =>
        item.id === input.diseaseId ? updatedDisease : item,
      ),
    }

    this.saveWorkspace(updatedWorkspace)

    return updatedDisease
  }

  async sendAiPrompt(
    input: SendAiAdvisoryPromptInput,
  ): Promise<AiAdvisoryResponse> {
    return {
      answer: `This is a simulated advisory response for: ${input.prompt}`,
      citations: [],
      degraded: true,
    }
  }

  async markAllNotificationsRead(): Promise<CasesWorkspace> {
    const workspace = this.loadWorkspace()

    const updatedWorkspace: CasesWorkspace = {
      ...workspace,
      notifications: workspace.notifications.map((item) => ({
        ...item,
        read: true,
      })),
    }

    this.saveWorkspace(updatedWorkspace)

    return this.loadWorkspace()
  }

  async exportList(
    kind: CaseExportKind,
  ): Promise<{ readonly simulated: boolean }> {
    if (!['assigned', 'catalog', 'history'].includes(kind)) {
      throw new AppError('validation', `Unsupported export kind: ${kind}`)
    }

    return { simulated: true }
  }
}

export function createFixtureCasesAdapter(): CasesPort {
  return new FixtureCasesAdapter()
}
