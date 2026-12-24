import type { CaseId, DiseaseId } from '@/shared/types';
import { newIdempotencyKey } from '@/shared/api/httpClient'

import type {
  CaseDecisionMeta,
  DeactivateCatalogDiseaseInput,
  PendingReferralSummary,
  PublishCatalogVersionInput,
  RecordCaseDiagnosisInput,
  SaveCatalogDraftInput,
  SendAiAdvisoryPromptInput,
} from '../domain/models';

import {
  assertValidDiagnosisInput,
  canCloseCase,
  canDeactivateDisease,
  canLinkReferral,
  canPublishCatalogDraft,
  DomainRuleError,
} from '../domain/rules';

import type { CaseExportKind, CasesPort } from './ports';

export function createCasesUseCases(port: CasesPort) {
  return {
    getWorkspace: async (signal?: AbortSignal) => port.getWorkspace(signal),

    getCase: async (caseOrReferralId: string, signal?: AbortSignal) => (
      port.getCase(caseOrReferralId, signal)
    ),

    getDisease: async (diseaseId: DiseaseId, signal?: AbortSignal) => (
      port.getDisease(diseaseId, signal)
    ),

    linkPendingReferral: async (
      referral: PendingReferralSummary,
      meta: CaseDecisionMeta,
    ) => {
      if (!canLinkReferral(referral)) {
        throw new DomainRuleError(
          'INVALID_CASE_STATUS',
          `Referral ${referral.referralId} cannot be linked.`,
        );
      }

      return port.linkPendingReferral(referral.referralId, meta);
    },

    recordDiagnosis: async (input: RecordCaseDiagnosisInput) => {
      const caseRecord = await port.getCase(input.caseId);
      const disease = await port.getDisease(input.diseaseId);

      assertValidDiagnosisInput(input, caseRecord, disease);

      return port.recordDiagnosis(input);
    },

    closeCase: async (caseId: CaseId, meta?: CaseDecisionMeta) => {
      const caseRecord = await port.getCase(caseId)

      if (!canCloseCase(caseRecord)) {
        throw new DomainRuleError(
          'INVALID_CASE_STATUS',
          `Case ${caseId} cannot be closed.`,
        )
      }

      const decisionMeta: CaseDecisionMeta = {
        idempotencyKey: meta?.idempotencyKey ?? newIdempotencyKey(),
        expectedVersion: meta?.expectedVersion ?? caseRecord.version,
      }

      return port.closeCase(caseId, decisionMeta)
    },

    saveCatalogDraft: async (input: SaveCatalogDraftInput) => (
      port.saveCatalogDraft(input)
    ),

    publishCatalogVersion: async (input: PublishCatalogVersionInput) => {
      const workspace = await port.getWorkspace();

      if (!canPublishCatalogDraft(workspace.catalogVersions, workspace.diseases)) {
        throw new DomainRuleError(
          'INVALID_CASE_STATUS',
          'Catalog cannot be published because there is no publishable draft.',
        );
      }

      return port.publishCatalogVersion(input);
    },

    deactivateDisease: async (input: DeactivateCatalogDiseaseInput) => {
      const disease = await port.getDisease(input.diseaseId);

      if (!canDeactivateDisease(disease)) {
        throw new DomainRuleError(
          'INACTIVE_DISEASE',
          `Disease ${input.diseaseId} cannot be deactivated because it is not active.`,
        );
      }

      return port.deactivateDisease(input);
    },

    sendAiPrompt: async (input: SendAiAdvisoryPromptInput) => (
      port.sendAiPrompt(input)
    ),

    markAllNotificationsRead: async () => port.markAllNotificationsRead(),

    exportList: async (kind: CaseExportKind) => port.exportList(kind),
  };
}

export type CasesUseCases = ReturnType<typeof createCasesUseCases>;