import type {
    CaseId,
    DivisionId,
    DiseaseId,
    EstateId,
    ObservationId,
    ReferralId,
    UserId,
} from '@/shared/types';

export type CaseStatus = 'awaiting_diagnosis' | 'diagnosed' | 'closed';

export type ReferralLinkStatus = 'pending_case_link' | 'linked';

export type DiagnosisSeverity = 'Low' | 'Moderate' | 'High' | 'Critical';

export type FollowUpPriority = 'P1' | 'P2' | 'P3';

export type CatalogVersionStatus = 'Draft' | 'Active' | 'Published';

export type CatalogDiseaseStatus = 'active' | 'draft' | 'inactive';

export interface CaseDiagnosis {
    readonly id: string;
    readonly diseaseId: DiseaseId;
    readonly catalogVersion: number;
    readonly diseaseRevisionId: string;
    readonly severity: DiagnosisSeverity;
    readonly confirmedSymptomIds: readonly string[];
    readonly clinicalFindings: string;
    readonly recommendedAction: string;
    readonly recordedBy: UserId;
    readonly recordedAt: string;
}

export interface CaseFollowUpPlan {
    readonly priority: FollowUpPriority;
    readonly assignedTo?: UserId;
    readonly dueDate?: string;
    readonly notes?: string;
}

export interface CaseTimelineEvent {
    readonly id: string;
    readonly type: 'case_created' | 'referral_linked' | 'diagnosis_recorded' | 'case_closed';
    readonly occurredAt: string;
    readonly actorId?: UserId;
    readonly summary: string;
}

export interface CaseRecord {
    readonly id: CaseId;
    readonly referralId: ReferralId;
    readonly observationId: ObservationId;
    readonly estateId: EstateId;
    readonly divisionId: DivisionId;
    readonly status: CaseStatus;
    readonly version: number;
    readonly suspectedDiseaseId?: DiseaseId;
    readonly diagnosis?: CaseDiagnosis;
    readonly followUpPlan?: CaseFollowUpPlan;
    readonly timeline: readonly CaseTimelineEvent[];
}

export interface DiseaseSymptom {
    readonly id: string;
    readonly name: string;
    readonly description?: string;
}

export interface DiseaseReferenceImage {
    readonly id: string;
    readonly url: string;
    readonly caption?: string;
}

export interface DiseaseRevision {
    readonly revisionId: string;
    readonly versionNumber: number;
    readonly name: string;
    readonly summary: string;
    readonly symptoms: readonly DiseaseSymptom[];
    readonly referenceImages: readonly DiseaseReferenceImage[];
    readonly updatedAt: string;
    readonly updatedBy: UserId;
}

export interface CatalogDiseaseDetail {
    readonly id: DiseaseId;
    readonly code: string;
    readonly name: string;
    readonly status: CatalogDiseaseStatus;
    readonly activeRevision: DiseaseRevision;
    readonly draftRevision?: DiseaseRevision;
    readonly symptoms: readonly DiseaseSymptom[];
    readonly referenceImages: readonly DiseaseReferenceImage[];
}

export interface CatalogVersionSummary {
    readonly id: string;
    readonly versionNumber: number;
    readonly status: CatalogVersionStatus;
    readonly releaseNotes?: string;
    readonly publishedAt?: string;
}

export interface CaseNotificationItem {
    readonly id: string;
    readonly title: string;
    readonly createdAt: string;
    readonly read: boolean;
}

export interface PendingReferralSummary {
    readonly referralId: ReferralId;
    readonly observationId: ObservationId;
    readonly estateId: EstateId;
    readonly divisionId: DivisionId;
    readonly status: ReferralLinkStatus;
    readonly suspectedDiseaseId?: DiseaseId;
    readonly submittedAt: string;
}

export interface CasesKpiSummary {
    readonly totalCases: number;
    readonly pendingLinkCount: number;
    readonly awaitingDiagnosisCount: number;
    readonly diagnosedCount: number;
    readonly closedCount: number;
}

export interface CasesWorkspace {
    readonly cases: readonly CaseRecord[];
    readonly pendingReferrals: readonly PendingReferralSummary[];
    readonly catalogVersions: readonly CatalogVersionSummary[];
    readonly diseases: readonly CatalogDiseaseDetail[];
    readonly notifications: readonly CaseNotificationItem[];
    readonly kpi: CasesKpiSummary;
}

export interface CaseDecisionMeta {
    readonly idempotencyKey: string;
    readonly expectedVersion?: number;
}

export interface RecordCaseDiagnosisInput extends CaseDecisionMeta {
    readonly caseId: CaseId;
    readonly diseaseId: DiseaseId;
    readonly severity: DiagnosisSeverity;
    readonly confirmedSymptomIds: readonly string[];
    readonly clinicalFindings: string;
    readonly recommendedAction: string;
    readonly followUpPlan?: CaseFollowUpPlan;
}

export interface SaveCatalogDraftInput extends CaseDecisionMeta {
    readonly diseaseId: DiseaseId;
    readonly name: string;
    readonly summary: string;
    readonly symptoms: readonly DiseaseSymptom[];
    readonly referenceImages: readonly DiseaseReferenceImage[];
}

export interface PublishCatalogVersionInput extends CaseDecisionMeta {
    readonly versionNumber: number;
    readonly releaseNotes?: string;
}

export interface DeactivateCatalogDiseaseInput extends CaseDecisionMeta {
    readonly diseaseId: DiseaseId;
    readonly reason?: string;
}

export interface SendAiAdvisoryPromptInput extends CaseDecisionMeta {
    readonly caseId?: CaseId;
    readonly prompt: string;
}



