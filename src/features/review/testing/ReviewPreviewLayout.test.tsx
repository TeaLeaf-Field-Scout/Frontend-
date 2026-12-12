import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/shared/api'
import type { ReviewPort } from '../application/ports'
import { ReviewPreviewLayout } from '../dev/ReviewPreviewLayout'
import { useObservationReview } from '../presentation/services/queries'
import { useReviewServices } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'

function PreviewRoute({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/provider-probe']}>
      <Routes>
        <Route element={<ReviewPreviewLayout />}>
          <Route path="/provider-probe" element={children} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
}

function readProvider() {
  return renderHook(useReviewServices, { wrapper: PreviewRoute }).result.current.port
}

async function withoutNetworkOrPersistence(run: () => Promise<void>) {
  const spies = [
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network request')),
    vi.spyOn(XMLHttpRequest.prototype, 'open').mockImplementation(() => {}),
    vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(() => {}),
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {}),
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {}),
    vi.spyOn(Storage.prototype, 'clear').mockImplementation(() => {}),
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {}),
  ]
  try {
    await run()
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

const workspaceBefore = structuredClone(dashboardWorkspace)
const decisionMeta = { expectedVersion: 1, idempotencyKey: 'preview-provider-rejection-test' }
const unsupportedOperations = {
  claim: (port) => port.claim('OBS-013'),
  verify: (port) => port.verify('OBS-014', { note: 'Checked the submitted evidence.' }, decisionMeta),
  flag: (port) => port.flag('OBS-014', {
    reason: 'Unclear symptoms', category: 'Evidence quality', explanation: 'Symptoms need confirmation.', notifyFieldWorker: false,
  }, decisionMeta),
  requestCorrection: (port) => port.requestCorrection('OBS-014', {
    items: ['Retake a clearer image'], message: 'Please submit a clearer illustration.',
  }, decisionMeta),
  refer: (port) => port.refer('OBS-015', { expertId: 'USR-005', note: 'Please confirm the suspected disease.' }, decisionMeta),
  approveCorrection: (port) => port.approveCorrection('COR-005', {
    comparedRevisions: true, originalUnchanged: true, note: 'Both snapshots checked.',
  }, decisionMeta),
  rejectCorrection: (port) => port.rejectCorrection('COR-005', {
    reason: 'Evidence remains unclear', message: 'Please provide more symptom detail.', notifyFieldWorker: false,
  }, decisionMeta),
  simulateRevisionApplied: (port) => port.simulateRevisionApplied('COR-005', 1),
  simulateResubmission: (port) => port.simulateResubmission('COR-041', { note: 'Updated field note.', retakePhoto: false }, 1),
  recordExpertDiagnosis: (port) => port.recordExpertDiagnosis('OBS-023', {
    diseaseId: 'DIS-002', symptomsConfirmed: 'Raised patches', severity: 'Low',
    clinicalFindings: 'Findings recorded from the submitted evidence.', reasoning: 'Consistent with the recorded symptoms.',
    recommendedAction: 'Monitor symptoms.', followUpDescription: '', monitoringWindow: '', inspectionFocus: '', closeCase: false,
  }, decisionMeta),
  closeExpertCase: (port) => port.closeExpertCase('OBS-006', decisionMeta),
  quarantineDivision: (port) => port.quarantineDivision('OBS-006', { reason: 'Restrict operations pending inspection.' }, decisionMeta),
  releaseDivisionQuarantine: (port) => port.releaseDivisionQuarantine('DQU-001', { reason: 'Inspection completed.' }, decisionMeta),
  endProcess: (port) => port.endProcess('OBS-006', { reason: 'Case review completed.' }, decisionMeta),
  exportList: (port) => port.exportList('queue'),
} satisfies Record<Exclude<keyof ReviewPort, 'getWorkspace' | 'getObservationReview'>, (port: ReviewPort) => Promise<unknown>>

describe('ReviewPreviewLayout provider integration', () => {
  it('exposes the existing workspace and all 15 scoped detail records through the real child route', async () => {
    await withoutNetworkOrPersistence(async () => {
      const port = readProvider()
      expect(screen.getByText('Development Preview — Fixture Data')).toBeVisible()
      const workspace = await port.getWorkspace()
      expect(workspace).toEqual(workspaceBefore)
      expect(workspace.observations).toHaveLength(15)
      const details = await Promise.all(workspaceBefore.observations.map(({ id }) => port.getObservationReview(id)))
      expect(details.map(({ observation }) => observation)).toEqual(workspaceBefore.observations)
    })
  })

  it('reports an unknown ID with the typed not_found error', async () => {
    const port = readProvider()
    const error = await port.getObservationReview('OBS-999').catch((failure: unknown) => failure)
    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({ kind: 'not_found' })
  })

  it('accepts a live signal and rejects aborted reads before lookup', async () => {
    const port = readProvider()
    const controller = new AbortController()
    await expect(port.getObservationReview('OBS-005', controller.signal)).resolves.toMatchObject({ reviewId: 'REV-005' })
    controller.abort()
    await expect(port.getObservationReview('OBS-005', controller.signal)).rejects.toBe(controller.signal.reason)
    await expect(port.getObservationReview('OBS-999', controller.signal)).rejects.toBe(controller.signal.reason)
    await expect(port.getWorkspace(controller.signal)).rejects.toBe(controller.signal.reason)
  })

  it('passes a live query signal to the actual detail implementation', async () => {
    const throwIfAborted = vi.spyOn(AbortSignal.prototype, 'throwIfAborted')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result, unmount } = renderHook(() => useObservationReview('OBS-005'), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}><PreviewRoute>{children}</PreviewRoute></QueryClientProvider>
      ),
    })
    try {
      await waitFor(() => expect(result.current.data?.reviewId).toBe('REV-005'))
      expect(throwIfAborted.mock.contexts.some((signal) => signal instanceof AbortSignal && !signal.aborted)).toBe(true)
      expect(queryClient.getMutationCache().getAll()).toEqual([])
    } finally {
      unmount()
      queryClient.clear()
      throwIfAborted.mockRestore()
    }
  })

  it('returns detached nested workspace, correction, referral, revision and diagnosis data', async () => {
    await withoutNetworkOrPersistence(async () => {
      const port = readProvider()
      const [workspace, detail, diagnosis] = await Promise.all([
        port.getWorkspace(), port.getObservationReview('OBS-005'), port.getObservationReview('OBS-006'),
      ])
      const detailBefore = structuredClone(detail)
      const diagnosisBefore = structuredClone(diagnosis)
      workspace.observations[0].division.name = 'Edited division'
      workspace.corrections[0].items.push('Edited request')
      workspace.referrals[0].expert.fullName = 'Edited expert'
      detail.observation.division.name = 'Edited detail division'
      detail.revisions[0].decisions.length = 0
      detail.requests[0].items.push('Edited detail request')
      if (!diagnosis.expertDiagnosis || !diagnosis.referral) throw new Error('Expected recorded referral and diagnosis')
      diagnosis.expertDiagnosis.disease.name = 'Edited disease'
      diagnosis.referral.expert = 'Edited referral expert'

      expect(await port.getWorkspace()).toEqual(workspaceBefore)
      expect(await port.getObservationReview('OBS-005')).toEqual(detailBefore)
      expect(await port.getObservationReview('OBS-006')).toEqual(diagnosisBefore)
      expect(dashboardWorkspace).toEqual(workspaceBefore)
    })
  })

  it.each(Object.entries(unsupportedOperations))('rejects %s without mutating or using I/O', async (_operation, invoke) => {
    await withoutNetworkOrPersistence(async () => {
      const port = readProvider()
      const before = await Promise.all(workspaceBefore.observations.map(({ id }) => port.getObservationReview(id)))
      await expect(invoke(port)).rejects.toThrow('This operation is unavailable in the Review development preview')
      expect(await port.getWorkspace()).toEqual(workspaceBefore)
      expect(await Promise.all(workspaceBefore.observations.map(({ id }) => port.getObservationReview(id)))).toEqual(before)
      expect(dashboardWorkspace).toEqual(workspaceBefore)
    })
  })
})
