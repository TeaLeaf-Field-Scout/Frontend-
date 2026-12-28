import type {
  CaseId,
  DiseaseId,
  ReferralId,
} from '@/shared/types';

import type {
  CaseDecisionMeta,
  CaseRecord,
  CasesWorkspace,
  CatalogDiseaseDetail,
  DeactivateCatalogDiseaseInput,
  PublishCatalogVersionInput,
  RecordCaseDiagnosisInput,
  SaveCatalogDraftInput,
  SendAiAdvisoryPromptInput,
} from '../domain/models';

export type CaseExportKind = 'assigned' | 'catalog' | 'history';

export interface AiAdvisoryResponse {
  readonly answer: string;
  readonly citations: readonly string[];
  readonly degraded: boolean;
}

export interface CasesPort {
  getWorkspace(signal?: AbortSignal): Promise<CasesWorkspace>;

  getCase(
    caseOrReferralId: string,
    signal?: AbortSignal,
  ): Promise<CaseRecord>;

  getDisease(
    diseaseId: DiseaseId,
    signal?: AbortSignal,
  ): Promise<CatalogDiseaseDetail>;

  linkPendingReferral(
    referralId: ReferralId,
    meta: CaseDecisionMeta,
  ): Promise<CaseRecord>;

  recordDiagnosis(input: RecordCaseDiagnosisInput): Promise<CaseRecord>;

  closeCase(
    caseId: CaseId,
    meta: CaseDecisionMeta,
  ): Promise<CaseRecord>;

  saveCatalogDraft(input: SaveCatalogDraftInput): Promise<CatalogDiseaseDetail>;

  publishCatalogVersion(
    input: PublishCatalogVersionInput,
  ): Promise<CasesWorkspace>;

  deactivateDisease(
    input: DeactivateCatalogDiseaseInput,
  ): Promise<CatalogDiseaseDetail>;

  sendAiPrompt(input: SendAiAdvisoryPromptInput): Promise<AiAdvisoryResponse>;

  markAllNotificationsRead(): Promise<CasesWorkspace>;

  exportList(kind: CaseExportKind): Promise<{ readonly simulated: boolean }>;
}
