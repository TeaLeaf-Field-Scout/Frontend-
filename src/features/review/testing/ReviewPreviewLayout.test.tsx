import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/shared/api'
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

  it('executes stateful Review and Quarantine fixture commands in memory without mutating static seeds or using I/O', async () => {
    await withoutNetworkOrPersistence(async () => {
      const port = readProvider()
      const claimed = await port.claim('OBS-013')
      expect(claimed.observation.reviewStatus).toBe('in_review')
      await port.verify('OBS-013', { note: 'Verified in provider test' }, { expectedVersion: claimed.version, idempotencyKey: 'provider-verify-1' })
      const verified = await port.getObservationReview('OBS-013')
      expect(verified.observation.reviewStatus).toBe('verified')

      const quarantined = await port.quarantineDivision('OBS-006', { reason: 'Confirmed Grey blight' }, { expectedVersion: 0, idempotencyKey: 'provider-dq-1' })
      expect(quarantined.divisionQuarantine).toMatchObject({ id: 'DQ-001', status: 'Active', operationalStatus: 'restricted' })

      // Static seed module remains pristine and a fresh provider starts clean.
      expect(dashboardWorkspace).toEqual(workspaceBefore)
      const freshPort = readProvider()
      expect(await freshPort.getWorkspace()).toEqual(workspaceBefore)
    })
  })
})
