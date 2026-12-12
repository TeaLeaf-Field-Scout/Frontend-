import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { referralsPath } from '../dev/reviewPreviewPaths'
import type { Referral } from '../domain/models'
import { ReferralsPage } from '../presentation/pages/ReferralsPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

function renderReferrals(search = '', getWorkspace: ReviewPort['getWorkspace'] = async () => workspace) {
  const unavailable = vi.fn(async () => { throw new Error('Expected a workspace read only') })
  const port: ReviewPort = {
    getWorkspace,
    getObservationReview: unavailable,
    claim: unavailable,
    verify: unavailable,
    flag: unavailable,
    requestCorrection: unavailable,
    refer: unavailable,
    approveCorrection: unavailable,
    rejectCorrection: unavailable,
    simulateRevisionApplied: unavailable,
    simulateResubmission: unavailable,
    recordExpertDiagnosis: unavailable,
    closeExpertCase: unavailable,
    quarantineDivision: unavailable,
    releaseDivisionQuarantine: unavailable,
    endProcess: unavailable,
    exportList: unavailable,
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(
    <MemoryRouter initialEntries={[referralsPath + search]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <ReferralsPage />
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { unavailable, client }
}

it('orders the recorded referrals newest day first with ID as the tie-break and selects progress by keyboard', async () => {
  const originalWorkspace = structuredClone(workspace)
  const user = userEvent.setup()
  const { unavailable, client } = renderReferrals('', async () => ({
    ...workspace, referrals: [...workspace.referrals].reverse(),
  }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getAllByRole('button').map((button) => button.textContent)).toEqual(['REF-006', 'REF-023', 'REF-042'])
  expect(screen.getByRole('heading', { name: 'REF-006 progress' })).toBeVisible()
  expect(screen.getByText('Recorded diagnosis: DIAG-006')).toBeVisible()
  expect(within(table).getByRole('link', { name: 'OBS-006' })).toHaveAttribute('href', '/dev/reviews/observations/OBS-006')
  const next = within(table).getByRole('button', { name: 'REF-023' })
  next.focus()
  await user.keyboard('{Enter}')
  expect(next).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('heading', { name: 'REF-023 progress' })).toBeVisible()
  expect(screen.getByText('Linked case: CASE-023')).toBeVisible()
  expect(screen.getAllByText('Awaiting diagnosis').length).toBeGreaterThan(0)
  expect(screen.queryByText('Recorded diagnosis: DIAG-006')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /refer an observation|assign|close|submit/i })).not.toBeInTheDocument()
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
  expect(workspace).toEqual(originalWorkspace)
})

it('excludes records outside the workspace estate/division pairs, including a URL-selected record', async () => {
  const source = workspace.referrals[0]
  const outsideEstate = { ...source, id: 'REF-OUTSIDE', observation: { ...source.observation, estate: { id: 'OTHER', name: 'Other estate' } } }
  const outsideDivision = { ...source, id: 'REF-OTHER-DIV', observation: { ...source.observation, division: { id: 'OTHER', name: 'Other division' } } }
  renderReferrals('?sent=REF-OUTSIDE', async () => ({ ...workspace, referrals: [outsideEstate, outsideDivision, source] }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getAllByRole('button')).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'REF-006 progress' })).toBeVisible()
  expect(screen.queryByText(/REF-OUTSIDE|REF-OTHER-DIV/)).not.toBeInTheDocument()
})

it('preserves pending link status and independently recorded diagnosis without exposing an unconfirmed case', async () => {
  const pending: Referral = {
    ...workspace.referrals[0], id: 'REF-PENDING', linkStatus: 'pending_case_link', caseId: 'CASE-UNCONFIRMED', caseStatus: null,
  }
  renderReferrals('?sent=REF-PENDING', async () => ({ ...workspace, referrals: [...workspace.referrals, pending] }))
  expect(await screen.findByRole('heading', { name: 'REF-PENDING progress' })).toBeVisible()
  expect(screen.getByText('Pending case link')).toBeVisible()
  expect(screen.getByText('Waiting for case link')).toBeVisible()
  expect(screen.getByText('Recorded diagnosis: DIAG-006')).toBeVisible()
  expect(screen.queryByText('CASE-UNCONFIRMED')).not.toBeInTheDocument()
  expect(screen.queryByText(/referral REF-PENDING sent/i)).not.toBeInTheDocument()
})

it('marks missing case and diagnosis data unavailable and renders the observation as plain text when absent', async () => {
  const referral: Referral = { ...workspace.referrals[0], caseId: null, diagnosis: null, referredAt: '' }
  renderReferrals('', async () => ({ ...workspace, referrals: [referral], observations: [] }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getByText('OBS-006 · unavailable')).toBeVisible()
  expect(within(table).queryByRole('link')).not.toBeInTheDocument()
  expect(within(table).getByText('Case link unavailable')).toBeVisible()
  expect(within(table).getByText('Diagnosis record unavailable')).toBeVisible()
  expect(within(table).getAllByText('Not recorded')).toHaveLength(3)
})

it('shows the empty state without a selected progress panel', async () => {
  renderReferrals('', async () => ({ ...workspace, referrals: [] }))
  expect(await screen.findByText('No referrals in your scope')).toBeVisible()
  expect(screen.queryByRole('heading', { name: /progress/ })).not.toBeInTheDocument()
})

it('shows a pending workspace read and retries a failed read', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(workspace)
  const user = userEvent.setup()
  renderReferrals('', getWorkspace)
  expect(screen.getByLabelText('Loading expert referrals')).toHaveAttribute('aria-busy', 'true')
  await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('table', { name: 'Expert referrals' })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
})
