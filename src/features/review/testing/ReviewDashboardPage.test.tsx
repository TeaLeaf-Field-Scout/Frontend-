import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PageBreadcrumbsProvider, usePageBreadcrumbOverride } from '@/shared/components'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ReviewDashboardPage } from '../presentation/pages/ReviewDashboardPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

const clock = fixedClock('2026-10-21T10:00:00+05:30')

function renderDashboard(getWorkspace: ReviewPort['getWorkspace'] = async () => workspace) {
  const unexpectedCall = async () => {
    throw new Error('The Dashboard should only load the Review workspace')
  }
  const port: ReviewPort = {
    getWorkspace,
    getObservationReview: unexpectedCall,
    claim: unexpectedCall,
    verify: unexpectedCall,
    flag: unexpectedCall,
    requestCorrection: unexpectedCall,
    refer: unexpectedCall,
    approveCorrection: unexpectedCall,
    rejectCorrection: unexpectedCall,
    simulateRevisionApplied: unexpectedCall,
    simulateResubmission: unexpectedCall,
    recordExpertDiagnosis: unexpectedCall,
    closeExpertCase: unexpectedCall,
    quarantineDivision: unexpectedCall,
    releaseDivisionQuarantine: unexpectedCall,
    endProcess: unexpectedCall,
    exportList: unexpectedCall,
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  return render(
    <MemoryRouter initialEntries={['/reviews/dashboard']}>
      <QueryClientProvider client={queryClient}>
        <ReviewContext.Provider value={{ port, clock, demo: true }}>
          <PageBreadcrumbsProvider>
            <Routes>
              <Route path="/reviews/dashboard" element={<><ReviewDashboardPage /><ReviewBreadcrumb /></>} />
              <Route path="*" element={<Location />} />
            </Routes>
          </PageBreadcrumbsProvider>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

function ReviewBreadcrumb() {
  const review = usePageBreadcrumbOverride()?.[0]
  return review?.to && <a href={review.to}>{review.label}</a>
}

function Location() {
  const { pathname, search } = useLocation()
  return <output>{pathname}{search}</output>
}

describe('Supervisor Dashboard', () => {
  it('renders the five KPIs and source-clock date', async () => {
    renderDashboard()
    expect(await screen.findByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
    expect(screen.getByText(/Wed 21 Oct 2026/)).toBeVisible()
    const kpis = { 'Awaiting review': 3, 'In review': 2, 'Open corrections': 2, 'Active referrals': 3, Verified: 2 }
    for (const [label, value] of Object.entries(kpis)) {
      expect(within(screen.getByRole('region', { name: label })).getByText(String(value))).toBeVisible()
    }
  })

  it('renders status distribution, attention items, and pending counts by division', async () => {
    renderDashboard()
    const distribution = await screen.findByRole('list', { name: 'Review status distribution' })
    expect(within(distribution).getAllByRole('listitem').map(item => item.textContent)).toEqual([
      'Submitted3', 'Resubmitted1', 'In Review2', 'Verified2', 'Flagged3', 'Correction Requested1', 'Referred1', 'Decision2',
    ])
    expect(screen.getByRole('heading', { name: 'Needs your attention' })).toBeVisible()
    expect(screen.getByRole('link', { name: /COR-041 awaiting field worker/ })).toHaveAttribute('href', '/review/corrections/COR-041')
    expect(screen.getByRole('link', { name: /COR-005 resubmitted/ })).toBeVisible()
    const divisions = screen.getByRole('list', { name: 'Pending by division' })
    expect(within(divisions).getAllByRole('listitem').map(item => item.textContent)).toEqual([
      'Riverbank (DIV-004)3', 'East Hills (DIV-005)2', 'West Terrace (DIV-006)1',
    ])
  })

  it('shows the oldest submitted observations first and navigates from the table', async () => {
    renderDashboard()
    const table = await screen.findByRole('table', { name: 'Oldest awaiting review' })
    const rows = within(table).getAllByRole('row').slice(1)
    const oldest = ['OBS-022', 'OBS-031', 'OBS-013']
    expect(rows).toHaveLength(oldest.length)
    for (const [index, id] of oldest.entries()) {
      expect(within(rows[index]).getByRole('link', { name: id })).toHaveAttribute('href', `/review/observations/${id}`)
    }
    expect(within(rows[0]).getByRole('cell', { name: '17 days' })).toBeVisible()
    await userEvent.click(within(rows[0]).getByRole('link', { name: 'Review OBS-022' }))
    expect(screen.getByRole('status')).toHaveTextContent('/review/observations/OBS-022')
  })

  it('generates Dashboard, queue, assignment, correction and referral links', async () => {
    renderDashboard()
    await screen.findByRole('heading', { name: 'Supervisor Dashboard' })
    const links = {
      Review: '/reviews/dashboard',
      'Observation Review': '/review/queue',
      'Fieldwork Assignments': '/assignments',
      'View queue': '/review/queue?status=submitted',
    }
    for (const [name, href] of Object.entries(links)) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
    expect(screen.getByRole('link', { name: /Awaiting review/ })).toHaveAttribute('href', '/review/queue?status=submitted')
    expect(screen.getByRole('link', { name: /In review/ })).toHaveAttribute('href', '/review/queue?status=in_review')
    expect(screen.getByRole('link', { name: /Open corrections/ })).toHaveAttribute('href', '/review/corrections')
    expect(screen.getByRole('link', { name: /Active referrals/ })).toHaveAttribute('href', '/review/referrals')
    expect(screen.getByRole('link', { name: /Verified/ })).toHaveAttribute('href', '/review/queue?status=verified')
  })

  it('shows the loading state while the workspace request is pending', () => {
    renderDashboard(() => new Promise(() => {}))
    expect(screen.getByLabelText('Loading supervisor dashboard')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('heading', { name: 'Supervisor Dashboard' })).toBeNull()
  })

  it('shows an error and reloads the workspace on retry', async () => {
    const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
      .mockRejectedValueOnce(new Error('Workspace unavailable'))
      .mockResolvedValueOnce(workspace)
    renderDashboard(getWorkspace)
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
    expect(getWorkspace).toHaveBeenCalledTimes(2)
  })

  it('shows empty panels for a workspace with no review activity', async () => {
    renderDashboard(async () => ({
      ...workspace,
      observations: [],
      corrections: [],
      referrals: [],
      quarantine: [],
      divisionQuarantines: [],
      followUpObservationIds: [],
    }))
    expect(await screen.findByRole('heading', { name: 'Nothing needs your attention' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'No observations awaiting review' })).toBeVisible()
  })
})
