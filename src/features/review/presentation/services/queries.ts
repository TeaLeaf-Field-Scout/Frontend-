import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type {
  ApproveCorrectionInput,
  CorrectionRequestInput,
  DecisionMeta,
  ExpertDiagnosisInput,
  FieldworkAssignmentUpdateInput,
  FlagInput,
  QuarantineAssignmentInput,
  QuarantineAssignmentUpdateInput,
  QuarantineDivisionInput,
  ReleaseDivisionInput,
  RemoveAssignmentInput,
  EndProcessInput,
  ReferralInput,
  RejectCorrectionInput,
  ReviewStatus,
  ReviewWorkspace,
  VerifyInput,
} from '../../domain/models'
import { RESULTING_STATUS, type ResubmissionInput } from '../../domain/rules'
import { useToast } from '@/shared/components'
import type { ReviewExportKind } from '../../application/ports'
import { errorText } from '../components/format'
import { useReviewServices } from './reviewServices'

export const reviewKeys = {
  all: ['review'] as const,
  workspace: () => ['review', 'workspace'] as const,
  observation: (id: string) => ['review', 'observation', id] as const,
  quarantineAssignmentOptions: (id: string) => ['review', 'quarantineAssignmentOptions', id] as const,
  createdQuarantineAssignments: () => ['review', 'createdQuarantineAssignments'] as const,
  fieldworkAssignmentState: () => ['review', 'fieldworkAssignmentState'] as const,
}

export function useReviewWorkspace() {
  const { port } = useReviewServices()
  return useQuery({ queryKey: reviewKeys.workspace(), queryFn: ({ signal }) => port.getWorkspace(signal) })
}

export function useObservationReview(id: string) {
  const { port } = useReviewServices()
  return useQuery({ queryKey: reviewKeys.observation(id), queryFn: ({ signal }) => port.getObservationReview(id, signal) })
}

export function useQuarantineAssignmentOptions(quarantineId: string) {
  const { port } = useReviewServices()
  return useQuery({
    queryKey: reviewKeys.quarantineAssignmentOptions(quarantineId),
    queryFn: ({ signal }) => {
      if (!port.getQuarantineAssignmentOptions) throw new Error('Quarantine assignment options are unavailable.')
      return port.getQuarantineAssignmentOptions(quarantineId, signal)
    },
  })
}

export function useCreatedQuarantineAssignments() {
  const { port } = useReviewServices()
  return useQuery({
    queryKey: reviewKeys.createdQuarantineAssignments(),
    queryFn: ({ signal }) => port.getCreatedQuarantineAssignments ? port.getCreatedQuarantineAssignments(signal) : Promise.resolve([]),
  })
}

export function useFieldworkAssignmentState() {
  const { port } = useReviewServices()
  return useQuery({
    queryKey: reviewKeys.fieldworkAssignmentState(),
    queryFn: ({ signal }) => port.getFieldworkAssignmentState ? port.getFieldworkAssignmentState(signal) : Promise.resolve({ overrides: [], historyEntries: [] }),
  })
}

type Meta = { meta: DecisionMeta }

/**
 * Writes an observation's new review status into the cached workspace (queue, dashboard
 * counts) at once, so no screen shows the previous status while the refetch runs.
 */
function setCachedStatus(client: QueryClient, observationId: string, status: ReviewStatus) {
  client.setQueryData<ReviewWorkspace>(reviewKeys.workspace(), (workspace) =>
    workspace && {
      ...workspace,
      observations: workspace.observations.map((item) => (item.id === observationId ? { ...item, reviewStatus: status } : item)),
    },
  )
}

const refreshReviewData = (client: QueryClient) =>
  Promise.all([client.invalidateQueries({ queryKey: reviewKeys.all }), client.invalidateQueries({ queryKey: ['capture'] })])

/**
 * Claims a Submitted observation when the Supervisor opens it (Submitted → In review).
 * The claimed record replaces the cached review immediately; other statuses come back unchanged.
 */
export function useClaimObservation() {
  const { port } = useReviewServices()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => port.claim(id),
    onSuccess: async (review) => {
      client.setQueryData(reviewKeys.observation(review.observation.id), review)
      setCachedStatus(client, review.observation.id, review.observation.reviewStatus)
      await refreshReviewData(client)
    },
  })
}

/**
 * Review mutations. Success invalidates Review data and Capture reads, which show the same
 * shared review status. Review writes never change Capture assignment or evidence records.
 */
export function useReviewActions() {
  const { port } = useReviewServices()
  const client = useQueryClient()
  const refresh = async () => {
    await refreshReviewData(client)
  }
  const decided = (status: ReviewStatus) => async (_result: unknown, variables: { id: string }) => {
    setCachedStatus(client, variables.id, status)
    await refresh()
  }
  return {
    verify: useMutation({ mutationFn: (v: { id: string; input: VerifyInput } & Meta) => port.verify(v.id, v.input, v.meta), onSuccess: decided(RESULTING_STATUS.verify) }),
    flag: useMutation({ mutationFn: (v: { id: string; input: FlagInput } & Meta) => port.flag(v.id, v.input, v.meta), onSuccess: decided(RESULTING_STATUS.flag) }),
    requestCorrection: useMutation({ mutationFn: (v: { id: string; input: CorrectionRequestInput } & Meta) => port.requestCorrection(v.id, v.input, v.meta), onSuccess: decided(RESULTING_STATUS.requestCorrection) }),
    refer: useMutation({ mutationFn: (v: { id: string; input: ReferralInput } & Meta) => port.refer(v.id, v.input, v.meta), onSuccess: decided(RESULTING_STATUS.refer) }),
    /** Records the expert's diagnosis on their behalf; the observation stays Referred (shown as Decision). */
    recordDiagnosis: useMutation({ mutationFn: (v: { id: string; input: ExpertDiagnosisInput } & Meta) => port.recordExpertDiagnosis(v.id, v.input, v.meta), onSuccess: refresh }),
    release: useMutation({ mutationFn: (v: { id: string; input: ReleaseDivisionInput } & Meta) => port.releaseDivisionQuarantine(v.id, v.input, v.meta), onSuccess: refresh }),
    closeCase: useMutation({ mutationFn: (v: { id: string } & Meta) => port.closeExpertCase(v.id, v.meta), onSuccess: refresh }),
    quarantine: useMutation({ mutationFn: (v: { id: string; input: QuarantineDivisionInput } & Meta) => port.quarantineDivision(v.id, v.input, v.meta), onSuccess: refresh }),
    /** End Process keeps the review status: no cached status is rewritten, only the data is refreshed. */
    endProcess: useMutation({ mutationFn: (v: { id: string; input: EndProcessInput } & Meta) => port.endProcess(v.id, v.input, v.meta), onSuccess: refresh }),
    approve: useMutation({ mutationFn: (v: { id: string; input: ApproveCorrectionInput } & Meta) => port.approveCorrection(v.id, v.input, v.meta), onSuccess: refresh }),
    reject: useMutation({ mutationFn: (v: { id: string; input: RejectCorrectionInput } & Meta) => port.rejectCorrection(v.id, v.input, v.meta), onSuccess: refresh }),
    applyRevision: useMutation({ mutationFn: (v: { id: string; version: number }) => port.simulateRevisionApplied(v.id, v.version), onSuccess: refresh }),
    /** Fixture-only: the Field Worker's corrected resubmission (Capture mobile app stand-in). */
    resubmit: useMutation({
      mutationFn: (v: { id: string; input: ResubmissionInput; version: number }) => port.simulateResubmission(v.id, v.input, v.version),
      onSuccess: async (correction) => {
        setCachedStatus(client, correction.observation.id, 'resubmitted')
        await refresh()
      },
    }),
    createQuarantineAssignments: useMutation({
      mutationFn: (v: { input: QuarantineAssignmentInput } & Meta) => {
        if (!port.createQuarantineAssignments) throw new Error('Quarantine assignment creation is unavailable.')
        return port.createQuarantineAssignments(v.input, v.meta)
      },
      onSuccess: refresh,
    }),
    updateQuarantineAssignment: useMutation({
      mutationFn: (v: { id: string; input: QuarantineAssignmentUpdateInput } & Meta) => {
        if (!port.updateQuarantineAssignment) throw new Error('Quarantine assignment editing is unavailable.')
        return port.updateQuarantineAssignment(v.id, v.input, v.meta)
      },
      onSuccess: refresh,
    }),
    removeQuarantineAssignment: useMutation({
      mutationFn: (v: { id: string; input: RemoveAssignmentInput } & Meta) => {
        if (!port.removeQuarantineAssignment) throw new Error('Quarantine assignment removal is unavailable.')
        return port.removeQuarantineAssignment(v.id, v.input, v.meta)
      },
      onSuccess: refresh,
    }),
    updateFieldworkAssignment: useMutation({
      mutationFn: (v: { id: string; input: FieldworkAssignmentUpdateInput } & Meta) => {
        if (!port.updateFieldworkAssignment) throw new Error('Fieldwork assignment editing is unavailable.')
        return port.updateFieldworkAssignment(v.id, v.input, v.meta)
      },
      onSuccess: refresh,
    }),
    removeFieldworkAssignment: useMutation({
      mutationFn: (v: { id: string; input: RemoveAssignmentInput } & Meta) => {
        if (!port.removeFieldworkAssignment) throw new Error('Fieldwork assignment removal is unavailable.')
        return port.removeFieldworkAssignment(v.id, v.input, v.meta)
      },
      onSuccess: refresh,
    }),
  }
}

/** Export button: fixture mode reports that no file is produced; failures are shown, never hidden. */
export function useReviewExport(kind: ReviewExportKind) {
  const { port } = useReviewServices()
  const toast = useToast()
  const mutation = useMutation({ mutationFn: () => port.exportList(kind) })
  return {
    pending: mutation.isPending,
    run() {
      mutation.mutate(undefined, {
        onSuccess: (result) =>
          toast.show(
            result.simulated
              ? { tone: 'info', title: 'Export simulated', message: 'Demonstration data: no file is produced in fixture mode.' }
              : { tone: 'success', title: 'Export started' },
          ),
        onError: (error) => toast.show({ tone: 'error', title: 'Export failed', message: errorText(error) }),
      })
    },
  }
}
