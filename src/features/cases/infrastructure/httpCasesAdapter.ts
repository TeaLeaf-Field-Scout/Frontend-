import { AppError, type HttpClient } from '@/shared/api'
import type {
  CaseId,
  DiseaseId,
  DivisionId,
  EstateId,
  ObservationId,
  ReferralId,
  UserId,
} from '@/shared/types'
import type { AiAdvisoryResponse, CaseExportKind, CasesPort } from '../application/ports'
import type {
  CaseDiagnosis,
  CaseFollowUpPlan,
  CaseNotificationItem,
  CaseRecord,
  CaseStatus,
  CaseTimelineEvent,
  CatalogDiseaseDetail,
  CatalogDiseaseStatus,
  CatalogVersionStatus,
  CatalogVersionSummary,
  DiagnosisSeverity,
  DiseaseRevision,
  DiseaseSymptom,
  FollowUpPriority,
  PendingReferralSummary,
} from '../domain/models'

const DEV_AUTH_HEADERS = {
  'X-Dev-User-Id': 'USR-005',
  'X-Dev-Role': 'DISEASE_EXPERT',
  'X-Dev-Estates': 'EST-001,EST-002',
} as const

export interface HttpCasesAdapterOptions {
  readonly baseUrl?: string
  readonly getAccessToken?: () => string | null
  readonly useDevHeaders?: boolean
}

const DEFAULT_SYMPTOM_IDS = ['SYM-001'] as const
const DEFAULT_PATHOGEN = 'Unspecified pathogen'
const DEFAULT_CATEGORY = 'fungal'
const DEFAULT_GUIDANCE = 'Follow approved Tea Research Institute management protocol.'
const DEFAULT_RELEASE_NOTES = 'Published catalog version from Disease Expert workspace.'
const DEFAULT_DEACTIVATE_REASON = 'Deactivated by Disease Expert.'
const DEFAULT_ACTOR_ID = 'USR-005' as UserId
const HTTP_STATUS_UNAUTHORIZED = 401
const HTTP_STATUS_FORBIDDEN = 403
const HTTP_STATUS_NOT_FOUND = 404
const HTTP_STATUS_CONFLICT = 409
const HTTP_STATUS_UNAVAILABLE = 503
const DEFAULT_EXPECTED_VERSION = 1
const WORKSPACE_PAGE_SIZE = 100
const SYMPTOM_ID_PATTERN = /^SYM-\d+$/i

const API_PATHS = {
  workspace: `/api/v1/cases?page=1&pageSize=${WORKSPACE_PAGE_SIZE}`,
  history: '/api/v1/cases/history',
  caseById: (caseId: string) => `/api/v1/cases/${encodeURIComponent(caseId)}`,
  caseDiagnose: (caseId: string) => `/api/v1/cases/${encodeURIComponent(caseId)}/diagnose`,
  caseClose: (caseId: string) => `/api/v1/cases/${encodeURIComponent(caseId)}/close`,
  referralLink: (referralId: string) =>
    `/api/v1/cases/referrals/${encodeURIComponent(referralId)}/link`,
  catalogDiseases: '/api/v1/catalog/diseases',
  catalogDiseaseById: (diseaseId: string) =>
    `/api/v1/catalog/diseases/${encodeURIComponent(diseaseId)}`,
  catalogVersions: '/api/v1/catalog/versions',
  catalogDrafts: '/api/v1/catalog/drafts',
  catalogPublish: '/api/v1/catalog/versions/publish',
  catalogDeactivate: (diseaseId: string) =>
    `/api/v1/catalog/diseases/${encodeURIComponent(diseaseId)}/deactivate`,
  assistantPrompt: '/api/v1/assistant/prompt',
} as const

interface BackendCaseRow {
  id: string
  caseId: string
  referralId: string
  observationId: string
  estateId: string
  divisionId: string
  status: string
  version: number
  suspectedDiseaseId: string | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
}

interface BackendPendingReferralRow {
  id: string
  referralId: string
  observationId: string
  estateId: string
  divisionId: string
  suspectedDiseaseId: string | null
  linkStatus: string
  linkedCaseId: string | null
  createdAt: string
  updatedAt: string
}

interface BackendDiagnosisRow {
  id: string
  diagnosisId: string
  confirmedDiseaseUuid: string
  catalogVersionPinned: number
  severity: string
  confirmedSymptomIds: string[]
  clinicalFindings: string
  reasoning: string | null
  recommendedAction: string | null
  recordedBy: string
  diagnosedAt: string
}

interface BackendFollowUpRow {
  priority: string
  dueDate: string | null
  monitoringWindow: string
  inspectionFocus: string
  notes: string | null
}

interface BackendTimelineRow {
  id: string
  eventType: string
  actorId: string
  summary: string
  occurredAt: string
}

interface BackendSymptom {
  symptomId: string
  name: string
  plantPart: string | null
  description: string | null
  progressionStage: string | null
}

interface BackendDisease {
  diseaseId: string
  name: string
  pathogen: string | null
  category: string
  status: string
  catalogVersion: number
  summary: string | null
  symptoms?: BackendSymptom[]
  clinicalFindings?: string | null
  treatmentGuidance?: string | null
  stagedDraft?: {
    targetVersion: number
    proposedPayload: Record<string, unknown>
    note: string | null
    updatedBy: string
    updatedAt: string
  } | null
}

interface BackendCaseDetail extends BackendCaseRow {
  diagnosis: BackendDiagnosisRow | null
  disease: BackendDisease | null
  followUpPlan: BackendFollowUpRow | null
  timeline: BackendTimelineRow[]
}

interface BackendWorkspaceResponse {
  cases: BackendCaseRow[]
  pendingReferrals: BackendPendingReferralRow[]
  kpi: {
    totalCases: number
    pendingLinkCount: number
    awaitingDiagnosisCount: number
    diagnosedCount: number
    closedCount: number
  }
}

interface BackendHistoryItem {
  case: BackendCaseRow
  diagnosis: BackendDiagnosisRow
  disease: BackendDisease
}

interface BackendCatalogVersion {
  versionNumber: number
  status: string
  releaseNotes: string | null
  publishedBy: string | null
  publishedAt: string | null
  createdAt: string
}

/** Sends a JSON request to the Cases backend API with dev auth and idempotency headers. */
function mapHttpStatusToAppErrorKind(
  status: number,
): 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'unavailable' | 'unknown' {
  switch (status) {
    case HTTP_STATUS_UNAUTHORIZED:
      return 'unauthorized'
    case HTTP_STATUS_FORBIDDEN:
      return 'forbidden'
    case HTTP_STATUS_NOT_FOUND:
      return 'not_found'
    case HTTP_STATUS_CONFLICT:
      return 'conflict'
    case HTTP_STATUS_UNAVAILABLE:
      return 'unavailable'
    default:
      return 'unknown'
  }
}

function createRequestJson(adapterOptions: HttpCasesAdapterOptions) {
  const baseUrl = (adapterOptions.baseUrl ?? '').replace(/\/+$/, '')

  return async function requestJson<T>(
    path: string,
    requestOptions: {
      method?: 'GET' | 'POST'
      body?: unknown
      signal?: AbortSignal
      idempotencyKey?: string
    } = {},
  ): Promise<T> {
    const url = `${baseUrl}${path}`

    const headers: Record<string, string> = {
      Accept: 'application/json',
    }

    const accessToken = adapterOptions.getAccessToken?.()

    if (typeof accessToken === 'string' && accessToken.trim().length > 0) {
      headers.Authorization = `Bearer ${accessToken.trim()}`
    } else if (adapterOptions.useDevHeaders === true) {
      Object.assign(headers, DEV_AUTH_HEADERS)
    }

    if (requestOptions.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    if (requestOptions.idempotencyKey) {
      headers['Idempotency-Key'] = requestOptions.idempotencyKey
    }

    const response = await fetch(url, {
      method: requestOptions.method ?? 'GET',
      headers,
      body:
        requestOptions.body !== undefined
          ? JSON.stringify(requestOptions.body)
          : undefined,
      signal: requestOptions.signal,
    })

    if (!response.ok) {
      let message = `Cases API request to ${url} failed (${response.status}).`

      try {
        const payload = (await response.json()) as {
          message?: string | string[]
          error?: { message?: string }
        }

        if (payload.error?.message) {
          message = payload.error.message
        } else if (Array.isArray(payload.message)) {
          message = payload.message.join(', ')
        } else if (typeof payload.message === 'string') {
          message = payload.message
        }
      } catch {
        // Fall back to HTTP status text.
      }

      throw new AppError(
        mapHttpStatusToAppErrorKind(response.status),
        message,
        { status: response.status },
      )
    }

    return (await response.json()) as T
  }
}

function mapSeverityFromBackend(raw: string): DiagnosisSeverity {
  if (raw === 'Medium') return 'Moderate'
  if (raw === 'Low' || raw === 'Moderate' || raw === 'High' || raw === 'Critical') {
    return raw
  }
  return 'Moderate'
}

function mapSeverityToBackend(severity: DiagnosisSeverity): 'Low' | 'Medium' | 'High' | 'Critical' {
  return severity === 'Moderate' ? 'Medium' : severity
}

function mapPriorityFromBackend(raw: string): FollowUpPriority {
  if (raw === 'High' || raw === 'P1') return 'P1'
  if (raw === 'Low' || raw === 'P3') return 'P3'
  return 'P2'
}

function mapPriorityToBackend(priority: FollowUpPriority): 'Low' | 'Medium' | 'High' {
  if (priority === 'P1') return 'High'
  if (priority === 'P3') return 'Low'
  return 'Medium'
}

function mapCaseStatus(raw: string): CaseStatus {
  if (raw === 'diagnosed' || raw === 'closed') return raw
  return 'awaiting_diagnosis'
}

function mapDiseaseStatus(raw: string): CatalogDiseaseStatus {
  if (raw === 'draft' || raw === 'inactive') return raw
  return 'active'
}

function mapCatalogVersionStatus(raw: string): CatalogVersionStatus {
  if (raw === 'Active' || raw === 'Draft') return raw
  return 'Published'
}

function mapTimelineType(raw: string): CaseTimelineEvent['type'] {
  if (raw === 'referral_linked' || raw === 'diagnosis_recorded' || raw === 'case_closed') {
    return raw
  }
  return 'case_created'
}

function mapDisease(disease: BackendDisease): CatalogDiseaseDetail {
  const symptoms: DiseaseSymptom[] = (disease.symptoms ?? []).map((item) => ({
    id: item.symptomId,
    name: item.name,
    ...(item.description ? { description: item.description } : {}),
  }))

  const activeRevision: DiseaseRevision = {
    revisionId: `${disease.diseaseId}-v${disease.catalogVersion}`,
    versionNumber: disease.catalogVersion,
    name: disease.name,
    summary: disease.summary ?? 'No clinical summary recorded.',
    symptoms,
    referenceImages: [],
    updatedAt: disease.stagedDraft?.updatedAt ?? new Date().toISOString(),
    updatedBy: (disease.stagedDraft?.updatedBy ?? DEFAULT_ACTOR_ID) as UserId,
  }

  let draftRevision: DiseaseRevision | undefined
  if (disease.stagedDraft) {
    const payload = disease.stagedDraft.proposedPayload
    const draftSymptomIds = Array.isArray(payload.symptomIds)
      ? payload.symptomIds.filter((id): id is string => typeof id === 'string')
      : []

    draftRevision = {
      revisionId: `${disease.diseaseId}-v${disease.stagedDraft.targetVersion}-draft`,
      versionNumber: disease.stagedDraft.targetVersion,
      name: typeof payload.name === 'string' ? payload.name : disease.name,
      summary: typeof payload.summary === 'string' ? payload.summary : activeRevision.summary,
      symptoms:
        draftSymptomIds.length > 0
          ? draftSymptomIds.map((id) => {
            const existing = symptoms.find((symptom) => symptom.id === id)
            return existing ?? { id, name: id }
          })
          : symptoms,
      referenceImages: [],
      updatedAt: disease.stagedDraft.updatedAt,
      updatedBy: disease.stagedDraft.updatedBy as UserId,
    }
  }

  return {
    id: disease.diseaseId as DiseaseId,
    code: disease.diseaseId,
    name: disease.name,
    status: mapDiseaseStatus(disease.status),
    activeRevision,
    ...(draftRevision ? { draftRevision } : {}),
    symptoms,
    referenceImages: [],
  }
}

function mapDiagnosis(
  diagnosis: BackendDiagnosisRow,
  diseaseId: string,
): CaseDiagnosis {
  return {
    id: diagnosis.diagnosisId,
    diseaseId: diseaseId as DiseaseId,
    catalogVersion: diagnosis.catalogVersionPinned,
    diseaseRevisionId: `${diseaseId}-v${diagnosis.catalogVersionPinned}`,
    severity: mapSeverityFromBackend(diagnosis.severity),
    confirmedSymptomIds: diagnosis.confirmedSymptomIds ?? [],
    clinicalFindings: diagnosis.clinicalFindings,
    recommendedAction: diagnosis.recommendedAction ?? DEFAULT_GUIDANCE,
    recordedBy: diagnosis.recordedBy as UserId,
    recordedAt: diagnosis.diagnosedAt,
  }
}

function mapFollowUp(plan: BackendFollowUpRow): CaseFollowUpPlan {
  return {
    priority: mapPriorityFromBackend(plan.priority),
    ...(plan.dueDate ? { dueDate: plan.dueDate } : {}),
    ...(plan.notes ? { notes: plan.notes } : {}),
  }
}

function mapCase(
  row: BackendCaseRow,
  detail?: BackendCaseDetail,
): CaseRecord {
  const diagnosis =
    detail?.diagnosis && detail.disease
      ? mapDiagnosis(detail.diagnosis, detail.disease.diseaseId)
      : undefined

  const followUpPlan = detail?.followUpPlan
    ? mapFollowUp(detail.followUpPlan)
    : undefined

  const timeline: CaseTimelineEvent[] =
    detail?.timeline && detail.timeline.length > 0
      ? detail.timeline.map((event) => ({
        id: event.id,
        type: mapTimelineType(event.eventType),
        occurredAt: event.occurredAt,
        actorId: event.actorId as UserId,
        summary: event.summary,
      }))
      : [
        {
          id: `${row.caseId}-created`,
          type: 'case_created',
          occurredAt: row.createdAt,
          actorId: DEFAULT_ACTOR_ID,
          summary: `Case ${row.caseId} linked from ${row.referralId}.`,
        },
      ]

  return {
    id: row.caseId as CaseId,
    referralId: row.referralId as ReferralId,
    observationId: row.observationId as ObservationId,
    estateId: row.estateId as EstateId,
    divisionId: row.divisionId as DivisionId,
    status: mapCaseStatus(row.status),
    version: row.version,
    ...(row.suspectedDiseaseId
      ? { suspectedDiseaseId: row.suspectedDiseaseId as DiseaseId }
      : {}),
    ...(diagnosis ? { diagnosis } : {}),
    ...(followUpPlan ? { followUpPlan } : {}),
    timeline,
  }
}

function triggerCsvDownload(filename: string, rows: string[][]) {
  if (typeof document === 'undefined') return
  const csv = rows
    .map((cols) => cols.map((value) => `"${value.replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Live HTTP adapter connecting tealeaf-web-cases-copy directly to tealeaf-cases-backend-copy
 * over `/api/v1/*` with development auth headers and real PostgreSQL persistence.
 */
export function createHttpCasesAdapter(
  http: HttpClient,
  options: HttpCasesAdapterOptions = {},
): CasesPort {
  void http

  const requestJson = createRequestJson(options)
  const readNotificationIds = new Set<string>()

  return {
    async getWorkspace(signal) {
      const [workspaceRaw, historyRaw, diseasesRaw, versionsRaw] = await Promise.all([
        requestJson<BackendWorkspaceResponse>(API_PATHS.workspace, { signal }),
        requestJson<BackendHistoryItem[]>(API_PATHS.history, { signal }),
        requestJson<BackendDisease[]>(API_PATHS.catalogDiseases, { signal }),
        requestJson<BackendCatalogVersion[]>(API_PATHS.catalogVersions, { signal }),
      ])

      const historyByCaseId = new Map(historyRaw.map((item) => [item.case.caseId, item]))

      const cases: CaseRecord[] = workspaceRaw.cases.map((row) => {
        const historyItem = historyByCaseId.get(row.caseId)
        const detail: BackendCaseDetail | undefined = historyItem
          ? {
            ...row,
            diagnosis: historyItem.diagnosis,
            disease: historyItem.disease,
            followUpPlan: null,
            timeline: [],
          }
          : undefined
        return mapCase(row, detail)
      })

      const pendingReferrals: PendingReferralSummary[] = workspaceRaw.pendingReferrals.map(
        (referral) => ({
          referralId: referral.referralId as ReferralId,
          observationId: referral.observationId as ObservationId,
          estateId: referral.estateId as EstateId,
          divisionId: referral.divisionId as DivisionId,
          status: referral.linkStatus === 'linked' ? 'linked' : 'pending_case_link',
          ...(referral.suspectedDiseaseId
            ? { suspectedDiseaseId: referral.suspectedDiseaseId as DiseaseId }
            : {}),
          submittedAt: referral.createdAt,
        }),
      )

      const catalogVersions: CatalogVersionSummary[] = versionsRaw.map((version) => ({
        id: `CAT-v${version.versionNumber}`,
        versionNumber: version.versionNumber,
        status: mapCatalogVersionStatus(version.status),
        ...(version.releaseNotes ? { releaseNotes: version.releaseNotes } : {}),
        ...(version.publishedAt ? { publishedAt: version.publishedAt } : {}),
      }))

      const diseases = diseasesRaw.map(mapDisease)

      const notifications: CaseNotificationItem[] = pendingReferrals.map((referral) => {
        const id = `notif-${referral.referralId}`
        return {
          id,
          title: `Referral ${referral.referralId} (${referral.observationId}) awaits case linking`,
          createdAt: referral.submittedAt,
          read: readNotificationIds.has(id),
        }
      })

      return {
        cases,
        pendingReferrals,
        catalogVersions,
        diseases,
        notifications,
        kpi: workspaceRaw.kpi,
      }
    },

    async getCase(caseOrReferralId, signal) {
      const detail = await requestJson<BackendCaseDetail>(
        API_PATHS.caseById(caseOrReferralId),
        { signal },
      )
      return mapCase(detail, detail)
    },

    async getDisease(diseaseId, signal) {
      const disease = await requestJson<BackendDisease>(
        API_PATHS.catalogDiseaseById(diseaseId),
        { signal },
      )
      return mapDisease(disease)
    },

    async linkPendingReferral(referralId, meta) {
      const result = await requestJson<{ case: BackendCaseRow }>(
        API_PATHS.referralLink(referralId),
        {
          method: 'POST',
          body: meta.expectedVersion ? { expectedVersion: meta.expectedVersion } : {},
          idempotencyKey: meta.idempotencyKey,
        },
      )
      return this.getCase(result.case.caseId)
    },

    async recordDiagnosis(input) {
      const symptomIds =
        input.confirmedSymptomIds.length > 0
          ? [...input.confirmedSymptomIds]
          : [...DEFAULT_SYMPTOM_IDS]

      await requestJson(API_PATHS.caseDiagnose(input.caseId), {
        method: 'POST',
        body: {
          diseaseId: input.diseaseId,
          severity: mapSeverityToBackend(input.severity),
          confirmedSymptomIds: symptomIds,
          clinicalFindings: input.clinicalFindings,
          recommendedAction: input.recommendedAction,
          expectedVersion: input.expectedVersion ?? DEFAULT_EXPECTED_VERSION,
          ...(input.followUpPlan
            ? {
              followUpPlan: {
                priority: mapPriorityToBackend(input.followUpPlan.priority),
                ...(input.followUpPlan.dueDate
                  ? { dueDate: new Date(input.followUpPlan.dueDate).toISOString() }
                  : {}),
                ...(input.followUpPlan.notes ? { notes: input.followUpPlan.notes } : {}),
              },
            }
            : {}),
        },
        idempotencyKey: input.idempotencyKey,
      })

      return this.getCase(input.caseId)
    },

    async closeCase(caseId, meta) {
      await requestJson(API_PATHS.caseClose(caseId), {
        method: 'POST',
        body: { expectedVersion: meta.expectedVersion ?? DEFAULT_EXPECTED_VERSION },
        idempotencyKey: meta.idempotencyKey,
      })

      return this.getCase(caseId)
    },

    async saveCatalogDraft(input) {
      const existingDiseases = await requestJson<BackendDisease[]>(API_PATHS.catalogDiseases)
      const existing = existingDiseases.find((item) => item.diseaseId === input.diseaseId)
      const validSymptomIds = input.symptoms
        .map((symptom) => symptom.id.trim())
        .filter((id) => SYMPTOM_ID_PATTERN.test(id))

      const result = await requestJson<{ diseaseId: string }>(API_PATHS.catalogDrafts, {
        method: 'POST',
        body: {
          ...(existing ? { diseaseId: existing.diseaseId } : {}),
          name: input.name,
          pathogen: existing?.pathogen ?? DEFAULT_PATHOGEN,
          category: existing?.category ?? DEFAULT_CATEGORY,
          summary: input.summary,
          clinicalFindings: existing?.clinicalFindings ?? input.summary,
          treatmentGuidance: existing?.treatmentGuidance ?? DEFAULT_GUIDANCE,
          symptomIds:
            validSymptomIds.length > 0 ? validSymptomIds : [...DEFAULT_SYMPTOM_IDS],
        },
        idempotencyKey: input.idempotencyKey,
      })

      return this.getDisease(result.diseaseId as DiseaseId)
    },

    async publishCatalogVersion(input) {
      await requestJson(API_PATHS.catalogPublish, {
        method: 'POST',
        body: {
          releaseNotes: input.releaseNotes?.trim() || DEFAULT_RELEASE_NOTES,
          confirmPinnedUnchanged: true,
          ...(input.expectedVersion ? { expectedVersion: input.expectedVersion } : {}),
        },
        idempotencyKey: input.idempotencyKey,
      })

      return this.getWorkspace()
    },

    async deactivateDisease(input) {
      await requestJson(API_PATHS.catalogDeactivate(input.diseaseId), {
        method: 'POST',
        body: {
          reason: input.reason?.trim() || DEFAULT_DEACTIVATE_REASON,
          ...(input.expectedVersion ? { expectedVersion: input.expectedVersion } : {}),
        },
        idempotencyKey: input.idempotencyKey,
      })

      return this.getDisease(input.diseaseId)
    },

    async sendAiPrompt(input) {
      return requestJson<AiAdvisoryResponse>(API_PATHS.assistantPrompt, {
        method: 'POST',
        body: {
          prompt: input.prompt,
          ...(input.caseId ? { caseId: input.caseId } : {}),
        },
        idempotencyKey: input.idempotencyKey,
      })
    },

    async markAllNotificationsRead() {
      const workspace = await this.getWorkspace()
      for (const item of workspace.notifications) {
        readNotificationIds.add(item.id)
      }
      return {
        ...workspace,
        notifications: workspace.notifications.map((item) => ({ ...item, read: true })),
      }
    },

    async exportList(kind: CaseExportKind) {
      const workspace = await this.getWorkspace()
      if (kind === 'catalog') {
        triggerCsvDownload('disease-catalog.csv', [
          ['Disease ID', 'Name', 'Status', 'Version', 'Symptoms'],
          ...workspace.diseases.map((disease) => [
            disease.code,
            disease.name,
            disease.status,
            `v${disease.activeRevision.versionNumber}`,
            String(disease.symptoms.length),
          ]),
        ])
      } else if (kind === 'history') {
        triggerCsvDownload('case-history.csv', [
          ['Case ID', 'Estate', 'Division', 'Disease', 'Severity', 'Status'],
          ...workspace.cases
            .filter((item) => item.diagnosis)
            .map((item) => [
              item.id,
              item.estateId,
              item.divisionId,
              item.diagnosis?.diseaseId ?? '',
              item.diagnosis?.severity ?? '',
              item.status,
            ]),
        ])
      } else {
        triggerCsvDownload('assigned-cases.csv', [
          ['Case ID', 'Referral ID', 'Observation ID', 'Estate', 'Division', 'Status'],
          ...workspace.cases.map((item) => [
            item.id,
            item.referralId,
            item.observationId,
            item.estateId,
            item.divisionId,
            item.status,
          ]),
        ])
      }
      return { simulated: false }
    },
  }
}
