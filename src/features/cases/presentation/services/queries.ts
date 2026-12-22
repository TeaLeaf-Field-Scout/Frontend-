import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CaseId, DiseaseId } from '@/shared/types'
import type { CaseExportKind } from '../../application/ports'
import type {
  CaseDecisionMeta,
  DeactivateCatalogDiseaseInput,
  PendingReferralSummary,
  PublishCatalogVersionInput,
  RecordCaseDiagnosisInput,
  SaveCatalogDraftInput,
  SendAiAdvisoryPromptInput,
} from '../../domain/models'
import { useCasesServices } from './casesServicesContext'

export const CASES_QUERY_KEYS = {
  all: ['cases'] as const,
  workspace: () => ['cases', 'workspace'] as const,
  record: (id: string) => ['cases', 'record', id] as const,
  disease: (id: DiseaseId) => ['cases', 'disease', id] as const,
}

export function useCasesWorkspace() {
  const { useCases } = useCasesServices()

  return useQuery({
    queryKey: CASES_QUERY_KEYS.workspace(),
    queryFn: ({ signal }) => useCases.getWorkspace(signal),
  })
}

export function useCaseRecord(caseOrReferralId: string) {
  const { useCases } = useCasesServices()

  return useQuery({
    queryKey: CASES_QUERY_KEYS.record(caseOrReferralId),
    queryFn: ({ signal }) => useCases.getCase(caseOrReferralId, signal),
    enabled: caseOrReferralId.length > 0,
  })
}

export function useCatalogDisease(diseaseId: DiseaseId) {
  const { useCases } = useCasesServices()

  return useQuery({
    queryKey: CASES_QUERY_KEYS.disease(diseaseId),
    queryFn: ({ signal }) => useCases.getDisease(diseaseId, signal),
    enabled: diseaseId.length > 0,
  })
}

export function useCasesActions() {
  const { useCases } = useCasesServices()
  const queryClient = useQueryClient()

  const invalidateCases = () =>
    queryClient.invalidateQueries({
      queryKey: CASES_QUERY_KEYS.all,
    })

  const linkPendingReferral = useMutation({
    mutationFn: ({
      referral,
      meta,
    }: {
      referral: PendingReferralSummary
      meta: CaseDecisionMeta
    }) => useCases.linkPendingReferral(referral, meta),
    onSuccess: invalidateCases,
  })

  const recordDiagnosis = useMutation({
    mutationFn: (input: RecordCaseDiagnosisInput) => useCases.recordDiagnosis(input),
    onSuccess: invalidateCases,
  })

  const closeCase = useMutation({
    mutationFn: ({
      caseId,
      meta,
    }: {
      caseId: CaseId
      meta: CaseDecisionMeta
    }) => useCases.closeCase(caseId, meta),
    onSuccess: invalidateCases,
  })

  const saveCatalogDraft = useMutation({
    mutationFn: (input: SaveCatalogDraftInput) => useCases.saveCatalogDraft(input),
    onSuccess: invalidateCases,
  })

  const publishCatalogVersion = useMutation({
    mutationFn: (input: PublishCatalogVersionInput) => useCases.publishCatalogVersion(input),
    onSuccess: invalidateCases,
  })

  const deactivateDisease = useMutation({
    mutationFn: (input: DeactivateCatalogDiseaseInput) => useCases.deactivateDisease(input),
    onSuccess: invalidateCases,
  })

  const sendAiPrompt = useMutation({
    mutationFn: (input: SendAiAdvisoryPromptInput) => useCases.sendAiPrompt(input),
    onSuccess: invalidateCases,
  })

  const markAllNotificationsRead = useMutation({
    mutationFn: () => useCases.markAllNotificationsRead(),
    onSuccess: invalidateCases,
  })

  const exportList = useMutation({
    mutationFn: (kind: CaseExportKind) => useCases.exportList(kind),
  })

  return {
    linkPendingReferral,
    recordDiagnosis,
    closeCase,
    saveCatalogDraft,
    publishCatalogVersion,
    deactivateDisease,
    sendAiPrompt,
    markAllNotificationsRead,
    exportList,
  }
}
