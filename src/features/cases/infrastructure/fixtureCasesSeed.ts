import type {
  CaseId,
  DiseaseId,
  DivisionId,
  EstateId,
  ObservationId,
  ReferralId,
  UserId,
} from '@/shared/types'
import type { CasesWorkspace, CatalogDiseaseDetail, DiseaseSymptom } from '../domain/models'

const UPDATED_BY = 'USR-005' as UserId

const symptoms: readonly DiseaseSymptom[] = [
  {
    id: 'SYM-001',
    name: 'Leaf spots',
    description: 'Visible spots or lesions on tea leaves.',
  },
  {
    id: 'SYM-002',
    name: 'Leaf yellowing',
    description: 'Yellow discoloration of leaf tissue.',
  },
  {
    id: 'SYM-003',
    name: 'Leaf blight',
    description: 'Areas of dead or damaged leaf tissue.',
  },
  {
    id: 'SYM-004',
    name: 'Leaf curling',
    description: 'Abnormal curling or distortion of leaves.',
  },
  {
    id: 'SYM-005',
    name: 'Algal growth',
    description: 'Visible algal growth on leaf surfaces.',
  },
  {
    id: 'SYM-006',
    name: 'Leaf discoloration',
    description: 'Unusual changes in normal leaf color.',
  },
]

const diseases: readonly CatalogDiseaseDetail[] = [
  {
    id: 'DIS-001' as DiseaseId,
    code: 'DIS-001',
    name: 'Blister blight',
    status: 'active',
    activeRevision: {
      revisionId: 'REV-001',
      versionNumber: 2,
      name: 'Blister blight',
      summary: 'A fungal disease affecting tea leaves and young shoots.',
      symptoms: [symptoms[0], symptoms[2], symptoms[5]],
      referenceImages: [],
      updatedAt: '2026-10-01T08:30:00+05:30',
      updatedBy: UPDATED_BY,
    },
    symptoms: [symptoms[0], symptoms[2], symptoms[5]],
    referenceImages: [],
  },
  {
    id: 'DIS-002' as DiseaseId,
    code: 'DIS-002',
    name: 'Grey blight',
    status: 'active',
    activeRevision: {
      revisionId: 'REV-002',
      versionNumber: 2,
      name: 'Grey blight',
      summary: 'A leaf disease associated with grey-coloured lesions.',
      symptoms: [symptoms[0], symptoms[1], symptoms[5]],
      referenceImages: [],
      updatedAt: '2026-10-01T08:30:00+05:30',
      updatedBy: UPDATED_BY,
    },
    symptoms: [symptoms[0], symptoms[1], symptoms[5]],
    referenceImages: [],
  },
  {
    id: 'DIS-003' as DiseaseId,
    code: 'DIS-003',
    name: 'Brown blight',
    status: 'active',
    activeRevision: {
      revisionId: 'REV-003',
      versionNumber: 2,
      name: 'Brown blight',
      summary: 'A disease that causes brown lesions on tea leaves.',
      symptoms: [symptoms[0], symptoms[2], symptoms[5]],
      referenceImages: [],
      updatedAt: '2026-10-01T08:30:00+05:30',
      updatedBy: UPDATED_BY,
    },
    symptoms: [symptoms[0], symptoms[2], symptoms[5]],
    referenceImages: [],
  },
  {
    id: 'DIS-004' as DiseaseId,
    code: 'DIS-004',
    name: 'Algal leaf spot',
    status: 'active',
    activeRevision: {
      revisionId: 'REV-004',
      versionNumber: 2,
      name: 'Algal leaf spot',
      summary: 'A leaf disease associated with visible algal spots.',
      symptoms: [symptoms[0], symptoms[4], symptoms[5]],
      referenceImages: [],
      updatedAt: '2026-10-01T08:30:00+05:30',
      updatedBy: UPDATED_BY,
    },
    symptoms: [symptoms[0], symptoms[4], symptoms[5]],
    referenceImages: [],
  },
]

const catalogVersions = [
  {
    id: 'CAT-001',
    versionNumber: 2,
    status: 'Active' as const,
    releaseNotes: 'Current approved disease catalog.',
    publishedAt: '2026-10-01T08:30:00+05:30',
  },
]

const cases: CasesWorkspace['cases'] = [
  {
    id: 'CASE-011' as CaseId,
    referralId: 'REF-011' as ReferralId,
    observationId: 'OBS-011' as ObservationId,
    estateId: 'EST-001' as EstateId,
    divisionId: 'DIV-002' as DivisionId,
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003' as DiseaseId,
    timeline: [],
  },
  {
    id: 'CASE-023' as CaseId,
    referralId: 'REF-023' as ReferralId,
    observationId: 'OBS-023' as ObservationId,
    estateId: 'EST-002' as EstateId,
    divisionId: 'DIV-005' as DivisionId,
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003' as DiseaseId,
    timeline: [],
  },
  {
    id: 'CASE-047' as CaseId,
    referralId: 'REF-047' as ReferralId,
    observationId: 'OBS-047' as ObservationId,
    estateId: 'EST-001' as EstateId,
    divisionId: 'DIV-002' as DivisionId,
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003' as DiseaseId,
    timeline: [],
  },
  {
    id: 'CASE-006' as CaseId,
    referralId: 'REF-006' as ReferralId,
    observationId: 'OBS-006' as ObservationId,
    estateId: 'EST-002' as EstateId,
    divisionId: 'DIV-006' as DivisionId,
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-002' as DiseaseId,
    diagnosis: {
      id: 'DIAG-006',
      diseaseId: 'DIS-002' as DiseaseId,
      catalogVersion: 2,
      diseaseRevisionId: 'REV-002',
      severity: 'Moderate',
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Previously recorded diagnosis.',
      recommendedAction: 'Follow the approved disease management guidance.',
      recordedBy: UPDATED_BY,
      recordedAt: '2026-10-07T15:00:00+05:30',
    },
    timeline: [],
  },
  {
    id: 'CASE-042' as CaseId,
    referralId: 'REF-042' as ReferralId,
    observationId: 'OBS-042' as ObservationId,
    estateId: 'EST-002' as EstateId,
    divisionId: 'DIV-006' as DivisionId,
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-002' as DiseaseId,
    diagnosis: {
      id: 'DIAG-042',
      diseaseId: 'DIS-002' as DiseaseId,
      catalogVersion: 2,
      diseaseRevisionId: 'REV-002',
      severity: 'High',
      confirmedSymptomIds: ['SYM-001', 'SYM-002'],
      clinicalFindings: 'Previously recorded diagnosis.',
      recommendedAction: 'Follow the approved disease management guidance.',
      recordedBy: UPDATED_BY,
      recordedAt: '2026-10-05T16:30:00+05:30',
    },
    timeline: [],
  },
]

const pendingReferrals: CasesWorkspace['pendingReferrals'] = [
  {
    referralId: 'REF-014' as ReferralId,
    observationId: 'OBS-014' as ObservationId,
    estateId: 'EST-002' as EstateId,
    divisionId: 'DIV-005' as DivisionId,
    status: 'pending_case_link',
    suspectedDiseaseId: 'DIS-002' as DiseaseId,
    submittedAt: '2026-10-15T14:30:00+05:30',
  },
]

function calculateKpis(
  casesList: CasesWorkspace['cases'],
  referralsList: CasesWorkspace['pendingReferrals'],
) {
  return {
    totalCases: casesList.length,
    pendingLinkCount: referralsList.filter((referral) => referral.status === 'pending_case_link').length,
    awaitingDiagnosisCount: casesList.filter((caseRecord) => caseRecord.status === 'awaiting_diagnosis').length,
    diagnosedCount: casesList.filter((caseRecord) => caseRecord.status === 'diagnosed').length,
    closedCount: casesList.filter((caseRecord) => caseRecord.status === 'closed').length,
  }
}

export function createInitialCasesWorkspace(): CasesWorkspace {
  return {
    cases,
    pendingReferrals,
    catalogVersions,
    diseases,
    notifications: [],
    kpi: calculateKpis(cases, pendingReferrals),
  }
}
