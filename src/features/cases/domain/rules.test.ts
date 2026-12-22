import { describe, expect, it } from "vitest";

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
    CatalogDiseaseDetail,
    CatalogVersionSummary,
    CaseRecord,
    PendingReferralSummary,
} from './models';

import {
    assertValidDiagnosisInput,
    canCloseCase,
    canDeactivateDisease,
    canLinkReferral,
    canPublishCatalogDraft,
    canRecordDiagnosis,
    DomainRuleError,
    isDiseaseSelectableForDiagnosis,
} from './rules';

function makeReferral(overrides: Partial<PendingReferralSummary> = {}): PendingReferralSummary {
    return {
        referralId: 'REF-014' as ReferralId,
        observationId: 'OBS-014' as ObservationId,
        estateId: 'EST-001' as EstateId,
        divisionId: 'DIV-001' as DivisionId,
        status: 'pending_case_link',
        submittedAt: '2026-01-01T00:00:00.000Z',
        ...overrides,
    };
}

function makeCase(overrides: Partial<CaseRecord> = {}): CaseRecord {
    return {
        id: 'case-1' as CaseId,
        referralId: 'ref-1' as ReferralId,
        observationId: 'obs-1' as ObservationId,
        estateId: 'est-1' as EstateId,
        divisionId: 'div-1' as DivisionId,
        status: 'awaiting_diagnosis',
        version: 1,
        timeline: [],
        ...overrides,
    };
}

function makeDisease(overrides: Partial<CatalogDiseaseDetail> = {},): CatalogDiseaseDetail {
    const baseRevision = {
        revisionId: 'rev-1',
        versionNumber: 1,
        name: 'Leaf Blight',
        summary: 'Fungal leaf lesions',
        symptoms: [{ id: 'sym-1', name: 'Brown spots' }],
        referenceImages: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedBy: 'user-1' as UserId,
    };

    return {
        id: 'dis-1' as DiseaseId,
        code: 'LB-01',
        name: 'Leaf Blight',
        status: 'active',
        activeRevision: baseRevision,
        symptoms: baseRevision.symptoms,
        referenceImages: [],
        ...overrides,
    };
}

describe('cases domain rules', () => {
    describe('canLinkReferral', () => {
        it('allows linking only when referral status is pending_case_link', () => {
            expect(canLinkReferral(makeReferral({ status: 'pending_case_link' }))).toBe(true);
            expect(canLinkReferral(makeReferral({ status: 'linked' }))).toBe(false);
        });
    });

    describe('canRecordDiagnosis & isDiseaseSelectableForDiagnosis', () => {
        it('allows diagnosis only when status is awaiting_diagnosis', () => {
            expect(
                canRecordDiagnosis(makeCase({ status: 'awaiting_diagnosis' })),
            ).toBe(true);
            expect(canRecordDiagnosis(makeCase({ status: 'diagnosed' }))).toBe(false);
            expect(canRecordDiagnosis(makeCase({ status: 'closed' }))).toBe(false);
        });

        it('allows selecting only active diseases', () => {
            expect(
                isDiseaseSelectableForDiagnosis(makeDisease({ status: 'active' })),
            ).toBe(true);
            expect(
                isDiseaseSelectableForDiagnosis(makeDisease({ status: 'draft' })),
            ).toBe(false);
            expect(
                isDiseaseSelectableForDiagnosis(makeDisease({ status: 'inactive' })),
            ).toBe(false);
        });
    });

    describe('canCloseCase', () => {
        it('allows closing only when diagnosed and a diagnosis is present', () => {
            const diagnosedCase = makeCase({
                status: 'diagnosed',
                diagnosis: {
                    id: 'DIAG-000001',
                    diseaseId: 'dis-1' as DiseaseId,
                    catalogVersion: 1,
                    diseaseRevisionId: 'rev-1',
                    severity: 'Moderate',
                    confirmedSymptomIds: ['SYM-001'],
                    clinicalFindings: 'Confirmed lesions on lower canopy',
                    recommendedAction: 'Apply targeted fungicide treatment',
                    recordedBy: 'user-1' as UserId,
                    recordedAt: '2026-01-02T00:00:00.000Z',
                },
            });
            expect(canCloseCase(diagnosedCase)).toBe(true);
            expect(
                canCloseCase(makeCase({ status: 'diagnosed', diagnosis: undefined })),
            ).toBe(false);
            expect(canCloseCase(makeCase({ status: 'awaiting_diagnosis' }))).toBe(false,);
            expect(canCloseCase(makeCase({ status: 'closed' }))).toBe(false);
        });
    });

    describe('canDeactivateDisease', () => {
        it('allows deactivating only active diseases', () => {
            expect(canDeactivateDisease(makeDisease({ status: 'active' }))).toBe(true);
            expect(canDeactivateDisease(makeDisease({ status: 'draft' }))).toBe(false);
            expect(canDeactivateDisease(makeDisease({ status: 'inactive' }))).toBe(false);
        });
    });

    describe('canPublishCatalogDraft', () => {
        it('returns true only when a Draft version and draft changes exist', () => {
            const draftVersion: CatalogVersionSummary = {
                id: 'ver-2',
                versionNumber: 2,
                status: 'Draft',
            };
            const publishedVersion: CatalogVersionSummary = {
                id: 'ver-1',
                versionNumber: 1,
                status: 'Published',
                publishedAt: '2026-01-01T00:00:00.000Z',
            };

            const diseaseWithDraft = makeDisease({
                draftRevision: {
                    ...makeDisease().activeRevision,
                    revisionId: 'rev-2-draft',
                    versionNumber: 2,
                },
            });

            expect(
                canPublishCatalogDraft(
                    [publishedVersion, draftVersion],
                    [diseaseWithDraft],
                ),
            ).toBe(true);
            expect(
                canPublishCatalogDraft(
                    [publishedVersion, draftVersion],
                    [makeDisease()],
                ),
            ).toBe(false);
            expect(
                canPublishCatalogDraft(
                    [publishedVersion], [diseaseWithDraft]
                ),
            ).toBe(false);
        });
    });

    describe('assertValidDiagnosisInput', () => {
        it('passes for valid input, awaiting_diagnosis case, and active disease', () => {
            expect(() =>
                assertValidDiagnosisInput(
                    { clinicalFindings: 'Distinct necrotic patches observed' },
                    makeCase({ status: 'awaiting_diagnosis' }),
                    makeDisease({ status: 'active' }),
                ),
            ).not.toThrow();
        });

        it('throws DomainRuleError on inactive disease, wrong status, or empty findings', () => {
            expect(() =>
                assertValidDiagnosisInput(
                    { clinicalFindings: 'Findings' },
                    makeCase({ status: 'awaiting_diagnosis' }),
                    makeDisease({ status: 'inactive' }),
                ),
            ).toThrow(DomainRuleError);

            expect(() =>
                assertValidDiagnosisInput(
                    { clinicalFindings: 'Findings' },
                    makeCase({ status: 'closed' }),
                    makeDisease({ status: 'active' }),
                ),
            ).toThrow(DomainRuleError);

            expect(() =>
                assertValidDiagnosisInput(
                    { clinicalFindings: ' ' },
                    makeCase({ status: 'awaiting_diagnosis' }),
                    makeDisease({ status: 'active' }),
                ),
            ).toThrow(DomainRuleError);
        });
    });
});

