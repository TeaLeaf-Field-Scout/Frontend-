import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/shared/api'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ObservationReviewPage } from '../presentation/pages/ObservationReviewPage'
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

function renderDetail(path: string, read: ReviewPort['getObservationReview'] = getObservationReviewFixture) {
  const getObservationReview = vi.fn(read)
  const unsupported = vi.fn(async () => {
    throw new Error('The detail page may only read its observation')
  })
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
            <Route path="/details/:observationId?" element={<ObservationReviewPage />} />
          </Routes>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { getObservationReview, ...view }
}

describe('Observation Review read-only page', () => {
  it.each(dashboardWorkspace.observations)('uses the common Details sections for $id ($reviewStatus)', async ({ id }) => {
    renderDetail(`/details/${id}`)
    expect(await screen.findByRole('heading', { name: `Observation Review · ${id}` })).toBeVisible()
    expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
      'Evidence', 'Referral and expert diagnosis', 'Observation', 'Review history', 'Revision history', 'Decision history',
    ])
  })

  it('shows loading and forwards query cancellation to the detail read', async () => {
    const { getObservationReview, unmount } = renderDetail('/details/OBS-005', () => new Promise(() => {}))
    expect(screen.getByLabelText('Loading observation review')).toHaveAttribute('aria-busy', 'true')
    expect(getObservationReview).toHaveBeenCalledWith('OBS-005', expect.any(AbortSignal))
    const signal = getObservationReview.mock.calls[0][1]
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('retries a retryable read error without creating a mutation', async () => {
    const read = vi.fn(getObservationReviewFixture)
      .mockRejectedValueOnce(new AppError('unavailable', 'Review workspace temporarily unavailable.'))
    renderDetail('/details/OBS-014', read)
    const error = await screen.findByRole('alert')
    expect(error).toHaveTextContent('Review workspace temporarily unavailable.')
    await userEvent.click(within(error).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-014' })).toBeVisible()
    expect(read.mock.calls.map(([id]) => id)).toEqual(['OBS-014', 'OBS-014'])
  })

  it('reports a missing ID without querying the port', () => {
    const { getObservationReview } = renderDetail('/details')
    expect(screen.getByRole('heading', { name: 'Observation ID is missing' })).toBeVisible()
    expect(getObservationReview).not.toHaveBeenCalled()
  })

  it('shows a typed not-found state without offering retry or another record', async () => {
    const { getObservationReview } = renderDetail('/details/OBS-999')
    expect(await screen.findByRole('heading', { name: 'This record could not be found' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(getObservationReview).toHaveBeenCalledTimes(1)
  })

  it('suppresses a mismatched result from the port', async () => {
    renderDetail('/details/OBS-014', () => getObservationReviewFixture('OBS-005'))
    expect(await screen.findByRole('alert')).toHaveTextContent('The returned record does not match the requested observation.')
    expect(screen.queryByText('OBSR-005-1')).not.toBeInTheDocument()
  })

  it('shows source metadata, synthetic evidence, symptoms, notes and the observation-level claim', async () => {
    renderDetail('/details/OBS-014')
    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-014' })).toBeVisible()
    expect(screen.getByText('Development preview · Read-only')).toBeVisible()
    for (const text of ['In Review', /Riverbend/, /East Hills/, /Hiruni Nadeesha/, /15 Oct 2026 · 14:15/, /Grey blight/, '±19 m', /Brown necrotic patches/, /Synthetic field note for observation OBS-014/]) {
      expect(screen.getAllByText(text)[0]).toBeVisible()
    }
    expect(screen.getByText(dashboardWorkspace.observations.find(({ id }) => id === 'OBS-014')?.assignmentId ?? 'Independent observation')).toBeVisible()
    const image = screen.getByRole('img', { name: 'Synthetic tea leaf evidence placeholder for OBS-014, revision 1' })
    expect(image).toHaveAccessibleDescription('Synthetic demonstration evidence')
    const evidence = within(screen.getByRole('heading', { name: 'Evidence' }).closest('section')!)
    expect(evidence.getByRole('heading', { name: 'Revision 1 · OBSR-014-1' })).toBeVisible()
    expect(evidence.queryByText('Latest submitted')).not.toBeInTheDocument()
    expect(evidence.queryByText('Pending candidate')).not.toBeInTheDocument()
    expect(evidence.getByText('Evidence received').nextElementSibling).toHaveTextContent('15 Oct 2026 · 16:05')
    const history = screen.getByRole('list', { name: 'Recorded Review events' })
    expect(within(history).getByText('Claimed for review')).toBeVisible()
    expect(within(history).getByText(/Malini Fernando · 15 Oct 2026/)).toBeVisible()
  })

  it('reports unavailable evidence, coordinates, notes and decisions explicitly', async () => {
    renderDetail('/details/OBS-013')
    expect(await screen.findByText('No evidence available.')).toBeVisible()
    expect(screen.getByText('No expert referral recorded.')).toBeVisible()
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0)
    expect(screen.getByText('No decisions recorded.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('ignores start=1, preserves both revisions and keeps the recorded decision on revision 1', async () => {
    const { getObservationReview } = renderDetail('/details/OBS-005?start=1')
    const revisions = await screen.findByRole('table', { name: 'Submitted revisions' })
    const original = within(revisions).getByRole('row', { name: /OBSR-005-1/ })
    const corrected = within(revisions).getByRole('row', { name: /OBSR-005-2/ })
    expect(original).toHaveTextContent('Original submission')
    expect(original).not.toHaveTextContent('Latest submitted')
    expect(corrected).toHaveTextContent('Latest submitted · Pending candidate')
    expect(revisions).not.toHaveTextContent(/effective/i)
    expect(screen.queryByRole('img', { name: /OBS-005, revision 1/ })).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: /OBS-005, revision 2/ })).toHaveAccessibleDescription('Synthetic demonstration evidence')
    expect(screen.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
    expect(screen.getByText('Latest submitted', { exact: true })).toBeVisible()
    expect(screen.getByText('Pending candidate', { exact: true })).toBeVisible()
    expect(screen.getByText('Evidence received').nextElementSibling).toHaveTextContent('Not recorded')
    const decisions = screen.getByRole('table', { name: 'Decisions on this observation' })
    expect(within(decisions).getByRole('row', { name: /OBSR-005-1.*Retake clearer image/ })).toBeVisible()
    expect(decisions).not.toHaveTextContent('OBSR-005-2')
    await userEvent.tab()
    expect(screen.getByRole('region', { name: 'Submitted revisions scroll area' })).toHaveFocus()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(getObservationReview).toHaveBeenCalledTimes(1)
  })

  it('uses the explicit latest revision and linked correction, and excludes derived pending events', async () => {
    renderDetail('/details/OBS-005', async (id) => {
      const record = await getObservationReviewFixture(id)
      const latest = record.revisions.find(({ id: revisionId }) => revisionId === 'OBSR-005-2')!
      latest.gps = '7.000, 80.700 · ±8 m'
      latest.symptoms = ['Newly recorded symptom']
      latest.note = 'Note from the second snapshot'
      record.revisions.reverse()
      record.requests = []
      record.history.push({ id: 'pending', title: 'Decision pending', state: 'open', at: null, by: null, detail: null })
      return record
    })
    const revisions = await screen.findByRole('table', { name: 'Submitted revisions' })
    expect(within(revisions).getByRole('row', { name: /OBSR-005-2/ })).toHaveTextContent('Latest submitted')
    expect(screen.queryByText(/Pending candidate/)).not.toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAccessibleName(/OBS-005, revision 2/)
    expect(screen.getByText('GPS coordinates').nextElementSibling).toHaveTextContent('7.000, 80.700')
    expect(screen.getByText('Symptoms', { exact: true }).nextElementSibling).toHaveTextContent('Newly recorded symptom')
    expect(screen.getByText('Field note', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Note from the second snapshot')
    expect(screen.queryByText('Decision pending')).not.toBeInTheDocument()
  })

  it('does not substitute original evidence when the latest snapshot is missing', async () => {
    renderDetail('/details/OBS-005', async (id) => {
      const record = await getObservationReviewFixture(id)
      return { ...record, revisions: record.revisions.filter(({ number }) => number !== record.observation.revisionNumber) }
    })
    expect(await screen.findByText('Latest submitted revision unavailable.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Submitted revisions' })).not.toHaveTextContent('Latest submitted')
    expect(screen.getByText('GPS coordinates').nextElementSibling).toHaveTextContent('Not recorded')
    expect(screen.getByText('Symptoms', { exact: true }).nextElementSibling).toHaveTextContent('Not recorded')
  })

  it.each([
    { scenario: 'two snapshots with the latest revision number', patch: { number: 2 }, targetId: 'OBSR-005-1' },
    { scenario: 'a missing stable ID', patch: { id: '' }, targetId: 'OBSR-005-2' },
    { scenario: 'a duplicate stable ID', patch: { id: 'OBSR-005-1' }, targetId: 'OBSR-005-2' },
    { scenario: 'a latest snapshot for a different observation', patch: { observationId: 'OBS-999' }, targetId: 'OBSR-005-2' },
  ])('withholds latest evidence and history labels for $scenario', async ({ patch, targetId }) => {
    renderDetail('/details/OBS-005', async (id) => {
      const record = await getObservationReviewFixture(id)
      return { ...record, revisions: record.revisions.map((revision) => revision.id === targetId ? { ...revision, ...patch } : revision) }
    })
    expect(await screen.findByText('Latest submitted revision unavailable.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    const history = screen.getByRole('table', { name: 'Submitted revisions' })
    expect(within(history).getAllByRole('row')).toHaveLength(3)
    expect(history).not.toHaveTextContent('Latest submitted')
  })

  it('keeps the validated latest snapshot selected when its photo is missing', async () => {
    renderDetail('/details/OBS-005', async (id) => {
      const record = await getObservationReviewFixture(id)
      return {
        ...record,
        revisions: record.revisions.map((revision) => revision.id === 'OBSR-005-2' ? { ...revision, photo: null } : revision),
      }
    })
    expect(await screen.findByText('No evidence available.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
    const history = screen.getByRole('table', { name: 'Submitted revisions' })
    expect(within(history).getByRole('row', { name: /OBSR-005-2/ })).toHaveTextContent('Latest submitted · Pending candidate')
    expect(within(history).getByRole('row', { name: /OBSR-005-1/ })).not.toHaveTextContent('Latest submitted')
  })

  it.each(['006', '042'])('displays the recorded expert diagnosis for OBS-%s', async (suffix) => {
    renderDetail(`/details/OBS-${suffix}`)
    expect(await screen.findByRole('heading', { name: 'Recorded expert diagnosis' })).toBeVisible()
    expect(screen.getByText(`REF-${suffix}`)).toBeVisible()
    expect(screen.getByText(`CASE-${suffix}`)).toBeVisible()
    expect(screen.getByText('Dr Tara Wijesinghe')).toBeVisible()
    expect(screen.getByText('Expert-reviewed demo diagnosis; not machine-generated')).toBeVisible()
  })

  it('shows the linked OBS-023 referral awaiting diagnosis', async () => {
    renderDetail('/details/OBS-023')
    expect(await screen.findByText('Awaiting diagnosis')).toBeVisible()
    expect(screen.getByText('CASE-023')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Recorded expert diagnosis' })).not.toBeInTheDocument()
  })

  it.each([
    { archivedAt: '2026-10-21T10:00:00+05:30', processEndedAt: null, label: 'Archived observation' },
    { archivedAt: null, processEndedAt: '2026-10-21T10:00:00+05:30', label: 'Process ended' },
  ])('keeps $label records read-only even with start=1', async ({ archivedAt, processEndedAt, label }) => {
    renderDetail('/details/OBS-013?start=1', async (id) => {
      const record = await getObservationReviewFixture(id)
      return { ...record, observation: { ...record.observation, archivedAt, processEndedAt } }
    })
    expect(await screen.findByText(label)).toBeVisible()
    expect(screen.getByText('Submitted', { selector: 'dd *' })).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
