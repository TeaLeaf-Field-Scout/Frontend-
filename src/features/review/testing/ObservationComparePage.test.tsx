import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/shared/api'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ObservationComparePage } from '../presentation/pages/ObservationComparePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'
import { getObservationReviewFixture } from './observationDetailsFixture'

const clock = fixedClock('2026-10-21T10:00:00+05:30')
const workspaceBefore = structuredClone(dashboardWorkspace)
const harnesses: Array<{ queryClient: QueryClient; unsupported: ReturnType<typeof vi.fn> }> = []

afterEach(() => {
  for (const { queryClient, unsupported } of harnesses.splice(0)) {
    expect(unsupported).not.toHaveBeenCalled()
    expect(queryClient.getMutationCache().getAll()).toEqual([])
    queryClient.clear()
  }
  expect(dashboardWorkspace).toEqual(workspaceBefore)
})

function renderComparison(path: string, read: ReviewPort['getObservationReview'] = getObservationReviewFixture) {
  const getObservationReview = vi.fn(read)
  const unsupported = vi.fn(async () => { throw new Error('The comparison may only read its observation') })
  const port: ReviewPort = {
    getObservationReview,
    getWorkspace: unsupported,
    claim: unsupported,
    verify: unsupported,
    flag: unsupported,
    requestCorrection: unsupported,
    refer: unsupported,
    approveCorrection: unsupported,
    rejectCorrection: unsupported,
    simulateRevisionApplied: unsupported,
    simulateResubmission: unsupported,
    recordExpertDiagnosis: unsupported,
    closeExpertCase: unsupported,
    quarantineDivision: unsupported,
    releaseDivisionQuarantine: unsupported,
    endProcess: unsupported,
    exportList: unsupported,
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  harnesses.push({ queryClient, unsupported })
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <ReviewContext.Provider value={{ port, clock, demo: true }}>
          <Routes>
            <Route path="/compare/:observationId?" element={<ObservationComparePage />} />
          </Routes>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { getObservationReview, ...view }
}

describe('Observation revision comparison page', () => {
  it('preserves OBS-005 snapshots, pending linkage and the recorded decision through read-only interactions', async () => {
    const baseline = await getObservationReviewFixture('OBS-005')
    const response = structuredClone(baseline)
    const { getObservationReview } = renderComparison('/compare/OBS-005?start=1', async () => response)

    expect(await screen.findByRole('heading', { name: 'Compare Versions · OBS-005' })).toBeVisible()
    const before = screen.getByRole('region', { name: 'Previous revision: OBSR-005-1' })
    const after = screen.getByRole('region', { name: 'Compared revision: OBSR-005-2' })
    expect(within(before).getByText('Original submission')).toBeVisible()
    expect(within(after).getByText('Latest submitted')).toBeVisible()
    expect(within(after).getByText('Pending candidate')).toBeVisible()
    expect(within(before).getByRole('img', { name: /OBS-005, revision 1/ })).toBeVisible()
    expect(within(after).getByRole('img', { name: /OBS-005, revision 2/ })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Correction request COR-005' })).toBeVisible()
    const history = screen.getByRole('table', { name: 'Revision history' })
    expect(within(history).getByRole('row', { name: /OBSR-005-1.*DEC-007/ })).toBeVisible()
    expect(within(history).getByRole('row', { name: /OBSR-005-2.*No decisions recorded/ })).toBeVisible()
    expect(screen.queryByText(/currently reviewing|effective revision/i)).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Compared revision' }), 'OBSR-005-1')
    expect(screen.getByText('Select two different revisions.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Inspect OBSR-005-2' }))
    await user.click(screen.getByRole('button', { name: 'Enlarge evidence for OBSR-005-2' }))
    expect(screen.getByRole('dialog')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(getObservationReview).toHaveBeenCalledTimes(1)
    expect(response).toEqual(baseline)
    expect(await getObservationReviewFixture('OBS-005')).toEqual(baseline)
  })

  it('uses explicit correction linkage and latest metadata independently of snapshot order', async () => {
    renderComparison('/compare/OBS-005', async (id) => {
      const review = await getObservationReviewFixture(id)
      const revisions = [...review.revisions].reverse()
      return { ...review, revisions, requests: [{ ...review.requests[0], correctionId: 'COR-OTHER' }] }
    })
    const after = await screen.findByRole('region', { name: 'Compared revision: OBSR-005-2' })
    expect(within(after).getByText('Latest submitted')).toBeVisible()
    expect(screen.queryByText('Pending candidate')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Correction request/ })).not.toBeInTheDocument()
  })

  it.each([
    { id: 'OBSR-005-2', observationId: 'OBS-005' },
    { id: '', observationId: 'OBS-005' },
    { id: 'OBSR-005-1', observationId: 'OBS-999' },
  ])('keeps decisions unavailable when their snapshot association is unresolved ($id, $observationId)', async (badReference) => {
    renderComparison('/compare/OBS-005', async (id) => {
      const review = await getObservationReviewFixture(id)
      return { ...review, revisions: [{ ...review.revisions[0], ...badReference }, review.revisions[1]] }
    })
    expect(await screen.findByText('Historical decision association unavailable')).toBeVisible()
    expect(screen.queryByText(/DEC-007/)).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Revision history' })).not.toBeInTheDocument()
  })

  it('handles loading and cancels the observation query on unmount', () => {
    const { getObservationReview, unmount } = renderComparison('/compare/OBS-005', () => new Promise(() => {}))
    expect(screen.getByLabelText('Loading observation review')).toHaveAttribute('aria-busy', 'true')
    const [id, signal] = getObservationReview.mock.calls[0]
    expect(id).toBe('OBS-005')
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('retries the same observation after a retryable read failure', async () => {
    const read = vi.fn(getObservationReviewFixture).mockRejectedValueOnce(new AppError('unavailable', 'Comparison unavailable temporarily.'))
    renderComparison('/compare/OBS-005', read)
    const error = await screen.findByRole('alert')
    expect(error).toHaveTextContent('Comparison unavailable temporarily.')
    await userEvent.click(within(error).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Compare Versions · OBS-005' })).toBeVisible()
    expect(read.mock.calls.map(([id]) => id)).toEqual(['OBS-005', 'OBS-005'])
  })

  it('reports not found and does not substitute another observation', async () => {
    renderComparison('/compare/OBS-999')
    expect(await screen.findByRole('heading', { name: 'This record could not be found' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('reports a missing ID without starting a read', () => {
    const { getObservationReview } = renderComparison('/compare')
    expect(screen.getByRole('heading', { name: 'Observation ID is missing' })).toBeVisible()
    expect(getObservationReview).not.toHaveBeenCalled()
  })

  it('suppresses comparisons returned for a different observation', async () => {
    renderComparison('/compare/OBS-014', () => getObservationReviewFixture('OBS-005'))
    expect(await screen.findByRole('alert')).toHaveTextContent('The returned record does not match the requested observation.')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
