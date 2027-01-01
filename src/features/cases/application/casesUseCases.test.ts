import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type {
  CaseId,
  DiseaseId,
  DivisionId,
  EstateId,
  ObservationId,
  ReferralId,
  UserId,
} from '@/shared/types';

import type {
  CaseRecord,
  CasesWorkspace,
  CatalogDiseaseDetail,
  DeactivateCatalogDiseaseInput,
  PublishCatalogVersionInput,
  RecordCaseDiagnosisInput,
  SaveCatalogDraftInput,
  SendAiAdvisoryPromptInput,
} from '../domain/models';

import { DomainRuleError } from '../domain/rules';

import { createCasesUseCases } from './casesUseCases';
import type { AiAdvisoryResponse, CasesPort } from './ports';

const mockPort = {
  getWorkspace: vi.fn(),
  getCase: vi.fn(),
  getDisease: vi.fn(),
  linkPendingReferral: vi.fn(),
  recordDiagnosis: vi.fn(),
  closeCase: vi.fn(),
  saveCatalogDraft: vi.fn(),
  publishCatalogVersion: vi.fn(),
  deactivateDisease: vi.fn(),
  sendAiPrompt: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  exportList: vi.fn(),
} satisfies CasesPort;

function makeDisease(
  overrides: Partial<CatalogDiseaseDetail> = {},
): CatalogDiseaseDetail {
  const baseRevision = {
    revisionId: 'REV-001',
    versionNumber: 1,
    name: 'Leaf Blight',
    summary: 'Fungal leaf lesions',
    symptoms: [{ id: 'SYM-001', name: 'Brown spots' }],
    referenceImages: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'USER-001' as UserId,
  };

  return {
    id: 'DISEASE-001' as DiseaseId,
    code: 'LB-001',
    name: 'Leaf Blight',
    status: 'active',
    activeRevision: baseRevision,
    symptoms: baseRevision.symptoms,
    referenceImages: [],
    ...overrides,
  };
}

function makeWorkspace(
  overrides: Partial<CasesWorkspace> = {},
): CasesWorkspace {
  const disease = makeDisease({
    status: 'draft',
  });

  return {
    cases: [],
    pendingReferrals: [],
    catalogVersions: [
      {
        id: 'CAT-001',
        versionNumber: 2,
        status: 'Draft',
        releaseNotes: 'Updated disease catalog.',
      },
    ],
    diseases: [disease],
    notifications: [],
    kpi: {
      totalCases: 0,
      pendingLinkCount: 0,
      awaitingDiagnosisCount: 0,
      diagnosedCount: 0,
      closedCount: 0,
    },
    ...overrides,
  };
}

function makeCase(overrides: Partial<CaseRecord> = {}): CaseRecord {
  return {
    id: 'CASE-014' as CaseId,
    referralId: 'REF-014' as ReferralId,
    observationId: 'OBS-014' as ObservationId,
    estateId: 'EST-001' as EstateId,
    divisionId: 'DIV-001' as DivisionId,
    status: 'awaiting_diagnosis',
    version: 1,
    timeline: [],
    ...overrides,
  };
}

describe('Cases use cases', () => {
  const useCases = createCasesUseCases(mockPort);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('reads', () => {
    it('forwards getWorkspace, getCase, and getDisease with AbortSignal', async () => {
      const controller = new AbortController();
      const workspace = makeWorkspace();
      const caseRecord = makeCase();
      const disease = makeDisease();

      mockPort.getWorkspace.mockResolvedValue(workspace);
      mockPort.getCase.mockResolvedValue(caseRecord);
      mockPort.getDisease.mockResolvedValue(disease);

      await expect(useCases.getWorkspace(controller.signal)).resolves.toBe(workspace);
      await expect(useCases.getCase('CASE-014', controller.signal)).resolves.toBe(caseRecord);
      await expect(
        useCases.getDisease('DISEASE-001' as DiseaseId, controller.signal),
      ).resolves.toBe(disease);

      expect(mockPort.getWorkspace).toHaveBeenCalledWith(controller.signal);
      expect(mockPort.getCase).toHaveBeenCalledWith('CASE-014', controller.signal);
      expect(mockPort.getDisease).toHaveBeenCalledWith('DISEASE-001', controller.signal);
    });
  });

  describe('linkPendingReferral', () => {
    it('links a valid pending referral', async () => {
      const referral = {
        referralId: 'REF-014',
        observationId: 'OBS-014',
        estateId: 'EST-001',
        divisionId: 'DIV-001',
        status: 'pending_case_link' as const,
        submittedAt: '2026-01-01T00:00:00.000Z',
      };

      const meta = {
        idempotencyKey: 'test-key-001',
      };

      const expectedCase = makeCase();

      mockPort.linkPendingReferral.mockResolvedValue(expectedCase);

      const result = await useCases.linkPendingReferral(referral, meta);

      expect(result).toBe(expectedCase);
      expect(mockPort.linkPendingReferral).toHaveBeenCalledWith(
        referral.referralId,
        meta,
      );
    });

    it('rejects a referral that is already linked', async () => {
      const referral = {
        referralId: 'REF-014',
        observationId: 'OBS-014',
        estateId: 'EST-001',
        divisionId: 'DIV-001',
        status: 'linked' as const,
        submittedAt: '2026-01-01T00:00:00.000Z',
      };

      const meta = {
        idempotencyKey: 'test-key-002',
      };

      await expect(
        useCases.linkPendingReferral(referral, meta),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.linkPendingReferral).not.toHaveBeenCalled();
    });
  });

  describe('recordDiagnosis', () => {
    it('records a valid diagnosis', async () => {
      const caseRecord = makeCase();
      const disease = makeDisease();

      const input: RecordCaseDiagnosisInput = {
        caseId: caseRecord.id,
        diseaseId: disease.id,
        severity: 'Moderate',
        confirmedSymptomIds: ['SYM-001'],
        clinicalFindings: 'Brown spots found on leaves.',
        recommendedAction: 'Apply the recommended treatment.',
        idempotencyKey: 'test-key-003',
      };

      const expectedCase = {
        ...caseRecord,
        status: 'diagnosed' as const,
      };

      mockPort.getCase.mockResolvedValue(caseRecord);
      mockPort.getDisease.mockResolvedValue(disease);
      mockPort.recordDiagnosis.mockResolvedValue(expectedCase);

      const result = await useCases.recordDiagnosis(input);

      expect(result).toBe(expectedCase);
      expect(mockPort.getCase).toHaveBeenCalledWith(caseRecord.id);
      expect(mockPort.getDisease).toHaveBeenCalledWith(disease.id);
      expect(mockPort.recordDiagnosis).toHaveBeenCalledWith(input);
    });

    it('rejects diagnosis when clinical findings are empty', async () => {
      const caseRecord = makeCase();
      const disease = makeDisease();

      const input: RecordCaseDiagnosisInput = {
        caseId: caseRecord.id,
        diseaseId: disease.id,
        severity: 'Moderate',
        confirmedSymptomIds: ['SYM-001'],
        clinicalFindings: '   ',
        recommendedAction: 'Apply the recommended treatment.',
        idempotencyKey: 'test-key-004',
      };

      mockPort.getCase.mockResolvedValue(caseRecord);
      mockPort.getDisease.mockResolvedValue(disease);

      await expect(
        useCases.recordDiagnosis(input),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.recordDiagnosis).not.toHaveBeenCalled();
    });

    it('rejects diagnosis when the selected disease is inactive', async () => {
      const caseRecord = makeCase();
      const inactiveDisease = makeDisease({ status: 'inactive' });

      const input: RecordCaseDiagnosisInput = {
        caseId: caseRecord.id,
        diseaseId: inactiveDisease.id,
        severity: 'Moderate',
        confirmedSymptomIds: ['SYM-001'],
        clinicalFindings: 'Brown spots found on leaves.',
        recommendedAction: 'Apply the recommended treatment.',
        idempotencyKey: 'test-key-004b',
      };

      mockPort.getCase.mockResolvedValue(caseRecord);
      mockPort.getDisease.mockResolvedValue(inactiveDisease);

      await expect(
        useCases.recordDiagnosis(input),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.recordDiagnosis).not.toHaveBeenCalled();
    });
  });

  describe('closeCase', () => {
    it('closes a diagnosed case', async () => {
      const caseRecord = makeCase({
        status: 'diagnosed',
        diagnosis: {
          id: 'DIAG-014',
          diseaseId: 'DISEASE-001' as DiseaseId,
          catalogVersion: 1,
          diseaseRevisionId: 'REV-001',
          severity: 'Moderate',
          confirmedSymptomIds: ['SYM-001'],
          clinicalFindings: 'Brown spots found on leaves.',
          recommendedAction: 'Apply recommended treatment.',
          recordedBy: 'USER-001' as UserId,
          recordedAt: '2026-01-01T00:00:00.000Z',
        },
      });

      const meta = {
        idempotencyKey: 'test-key-005',
      };

      const expectedCase = {
        ...caseRecord,
        status: 'closed' as const,
      };

      mockPort.getCase.mockResolvedValue(caseRecord);
      mockPort.closeCase.mockResolvedValue(expectedCase);

      const result = await useCases.closeCase(caseRecord.id, meta);

      expect(result).toBe(expectedCase);
      expect(mockPort.getCase).toHaveBeenCalledWith(caseRecord.id);
      expect(mockPort.closeCase).toHaveBeenCalledWith(caseRecord.id, {
        ...meta,
        expectedVersion: caseRecord.version,
      })
    });

    it('rejects closing a case awaiting diagnosis', async () => {
      const caseRecord = makeCase({
        status: 'awaiting_diagnosis',
      });

      const meta = {
        idempotencyKey: 'test-key-006',
      };

      mockPort.getCase.mockResolvedValue(caseRecord);

      await expect(
        useCases.closeCase(caseRecord.id, meta),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.getCase).toHaveBeenCalledWith(caseRecord.id);
      expect(mockPort.closeCase).not.toHaveBeenCalled();
    });
  });

  describe('saveCatalogDraft', () => {
    it('saves a catalog draft', async () => {
      const input: SaveCatalogDraftInput = {
        diseaseId: 'DISEASE-001' as DiseaseId,
        name: 'Leaf Blight Updated',
        summary: 'Updated fungal leaf disease information.',
        symptoms: [
          {
            id: 'SYM-001',
            name: 'Brown spots',
          },
        ],
        referenceImages: [],
        idempotencyKey: 'test-key-007',
      };

      const expectedDisease = makeDisease({
        name: input.name,
        activeRevision: {
          ...makeDisease().activeRevision,
          name: input.name,
          summary: input.summary,
        },
      });

      mockPort.saveCatalogDraft.mockResolvedValue(expectedDisease);

      const result = await useCases.saveCatalogDraft(input);

      expect(result).toEqual(expectedDisease);
      expect(mockPort.saveCatalogDraft).toHaveBeenCalledWith(input);
    });
  });

  describe('publishCatalogVersion', () => {
    it('publishes a catalog version when a draft exists', async () => {
      const input: PublishCatalogVersionInput = {
        versionNumber: 2,
        releaseNotes: 'Updated disease catalog.',
        idempotencyKey: 'test-key-008',
      };

      const workspace = makeWorkspace();

      mockPort.getWorkspace.mockResolvedValue(workspace);
      mockPort.publishCatalogVersion.mockResolvedValue(workspace);

      const result = await useCases.publishCatalogVersion(input);

      expect(result).toEqual(workspace);
      expect(mockPort.getWorkspace).toHaveBeenCalled();
      expect(mockPort.publishCatalogVersion).toHaveBeenCalledWith(input);
    });

    it('rejects publishing when no draft version exists', async () => {
      const input: PublishCatalogVersionInput = {
        versionNumber: 2,
        releaseNotes: 'Nothing drafted yet.',
        idempotencyKey: 'test-key-008b',
      };

      const workspaceWithoutDraft = makeWorkspace({
        catalogVersions: [
          {
            id: 'CAT-001',
            versionNumber: 1,
            status: 'Active',
            publishedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        diseases: [makeDisease({ status: 'active' })],
      });

      mockPort.getWorkspace.mockResolvedValue(workspaceWithoutDraft);

      await expect(
        useCases.publishCatalogVersion(input),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.publishCatalogVersion).not.toHaveBeenCalled();
    });
  });

  describe('deactivateDisease', () => {
    it('deactivates an active disease', async () => {
      const disease = makeDisease();

      const input: DeactivateCatalogDiseaseInput = {
        diseaseId: disease.id,
        reason: 'Disease information is outdated.',
        idempotencyKey: 'test-key-009',
      };

      const expectedDisease = makeDisease({
        status: 'inactive',
      });

      mockPort.getDisease.mockResolvedValue(disease);
      mockPort.deactivateDisease.mockResolvedValue(expectedDisease);

      const result = await useCases.deactivateDisease(input);

      expect(result).toEqual(expectedDisease);
      expect(mockPort.getDisease).toHaveBeenCalledWith(disease.id);
      expect(mockPort.deactivateDisease).toHaveBeenCalledWith(input);
    });

    it('rejects deactivating a disease that is already inactive', async () => {
      const disease = makeDisease({
        status: 'inactive',
      });

      const input: DeactivateCatalogDiseaseInput = {
        diseaseId: disease.id,
        reason: 'Already inactive.',
        idempotencyKey: 'test-key-010',
      };

      mockPort.getDisease.mockResolvedValue(disease);

      await expect(
        useCases.deactivateDisease(input),
      ).rejects.toBeInstanceOf(DomainRuleError);

      expect(mockPort.getDisease).toHaveBeenCalledWith(disease.id);
      expect(mockPort.deactivateDisease).not.toHaveBeenCalled();
    });
  });

  describe('sendAiPrompt', () => {
    it('sends an AI advisory prompt and returns the response', async () => {
      const input: SendAiAdvisoryPromptInput = {
        caseId: 'CASE-014' as CaseId,
        prompt: 'What could cause brown spots on tea leaves?',
        idempotencyKey: 'test-key-011',
      };

      const response: AiAdvisoryResponse = {
        answer: 'Brown spots may have several possible causes.',
        citations: ['Disease Catalog - Leaf Blight'],
        degraded: false,
      };

      mockPort.sendAiPrompt.mockResolvedValue(response);

      const result = await useCases.sendAiPrompt(input);

      expect(result).toEqual(response);
      expect(mockPort.sendAiPrompt).toHaveBeenCalledWith(input);
      expect(mockPort.sendAiPrompt).toHaveBeenCalledTimes(1);
    });
  });

  describe('markAllNotificationsRead', () => {
    it('marks all notifications as read and returns the updated workspace', async () => {
      const workspace = makeWorkspace();

      mockPort.markAllNotificationsRead.mockResolvedValue(workspace);

      const result = await useCases.markAllNotificationsRead();

      expect(result).toEqual(workspace);
      expect(mockPort.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    });
  });

  describe('exportList', () => {
    it('exports the assigned cases list', async () => {
      const expectedResult = {
        simulated: true,
      };

      mockPort.exportList.mockResolvedValue(expectedResult);

      const result = await useCases.exportList('assigned');

      expect(result).toEqual(expectedResult);
      expect(mockPort.exportList).toHaveBeenCalledWith('assigned');
      expect(mockPort.exportList).toHaveBeenCalledTimes(1);
    });
  });
});
