import type {
    CatalogDiseaseDetail,
    CatalogVersionSummary,
    CaseRecord,
    PendingReferralSummary,
    RecordCaseDiagnosisInput,
} from './models';

export type DomainValidationErrorCode = 'INVALID_CASE_STATUS' | 'INACTIVE_DISEASE' | 'MISSING_CLINICAL_FINDINGS' | 'MISSING_DIAGNOSIS';

export class DomainRuleError extends Error {
    public readonly code: DomainValidationErrorCode;

    public constructor(code: DomainValidationErrorCode, message: string) {
        super(message);
        this.name = 'DomainRuleError';
        this.code = code;
    }
}

export interface ValidationIssue {
    readonly code: DomainValidationErrorCode;
    readonly message: string;
}

export function canLinkReferral(referral: PendingReferralSummary): boolean {
    return referral.status === 'pending_case_link';
}

export function canRecordDiagnosis(caseRecord: CaseRecord): boolean {
    return caseRecord.status === 'awaiting_diagnosis';
}

export function canCloseCase(caseRecord: CaseRecord): boolean {
    return (
        caseRecord.status === 'diagnosed' && caseRecord.diagnosis !== undefined
    );
}

export function isDiseaseSelectableForDiagnosis(disease: CatalogDiseaseDetail): boolean {
    return disease.status === 'active';
}

export function canPublishCatalogDraft(versions: readonly CatalogVersionSummary[], diseases: readonly CatalogDiseaseDetail[],): boolean {
    const hasDraftVersion = versions.some((v) => v.status === 'Draft');
    if (!hasDraftVersion) {
        return false;
    }

    return diseases.some(
        (d) => d.status === 'draft' || d.draftRevision !== undefined,
    );
}

export function canDeactivateDisease(disease: CatalogDiseaseDetail): boolean {
    return disease.status === 'active';
}

export function validateDiagnosisInput(
    input: Pick<RecordCaseDiagnosisInput, 'clinicalFindings'>,
    caseRecord: CaseRecord,
    disease: CatalogDiseaseDetail,
): readonly ValidationIssue[] {
    const issues: ValidationIssue[] = [];

    if (!canRecordDiagnosis(caseRecord)) {
        issues.push(
            {
                code: 'INVALID_CASE_STATUS',
                message: `Case ${caseRecord.id} cannot be diagnosed when status is "${caseRecord.status}".`,
            }
        );
    }

    if (!isDiseaseSelectableForDiagnosis(disease)) {
        issues.push({
            code: 'INACTIVE_DISEASE',
            message: `Disease ${disease.id} is not active and cannot be selected for diagnosis.`,
        });
    }

    if (input.clinicalFindings.trim().length === 0) {
        issues.push({
            code: 'MISSING_CLINICAL_FINDINGS',
            message: 'Clinical findings are required before recording a diagnosis.',
        });
    }

    return issues;
}

export function assertValidDiagnosisInput(
    input: Pick<RecordCaseDiagnosisInput, 'clinicalFindings'>,
    caseRecord: CaseRecord,
    disease: CatalogDiseaseDetail,
): void {
    const issues = validateDiagnosisInput(input, caseRecord, disease);
    if (issues.length > 0) {
        const first = issues[0];
        throw new DomainRuleError(first.code, first.message);
    }
}

