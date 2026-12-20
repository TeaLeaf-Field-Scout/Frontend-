import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PageBreadcrumbsProvider, usePageBreadcrumbOverride } from '@/shared/components'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ReviewDashboardPage } from '../presentation/pages/ReviewDashboardPage'
import { ReviewQueuePage } from '../presentation/pages/ReviewQueuePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

const clock = fixedClock('2026-10-21T10:00:00+05:30')

function renderDashboard(
  getWorkspace: ReviewPort['getWorkspace'] = async () => workspace,
  props: { queuePath?: string } = {},
) {
  const unexpectedCall = vi.fn(async () => {
    throw new Error('The Dashboard should only load the Review workspace')
  })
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
  const dashboardPath = props.queuePath ? '/dev/reviews/dashboard' : '/reviews/dashboard'
  render(
    <MemoryRouter initialEntries={[dashboardPath]}>
      <QueryClientProvider client={queryClient}>
        <ReviewContext.Provider value={{ port, clock, demo: true }}>
          <PageBreadcrumbsProvider>
            <Routes>
              <Route path={dashboardPath} element={<><ReviewDashboardPage {...props} /><ReviewBreadcrumb /></>} />
              <Route path="/dev/reviews" element={<><ReviewQueuePage /><Location /></>} />
              <Route path="*" element={<Location />} />
            </Routes>
          </PageBreadcrumbsProvider>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { queryClient, unexpectedCall }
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
  it('keeps counts, attention and links within unique exact scope pairs while retaining archived totals', async () => {
    const base = workspace.observations[0]
    const correction = workspace.corrections[0]
    const otherEstate = { id: 'other estate', name: 'Other estate' }
    const outside = { id: 'outside', name: 'Outside' }
    const valid = { ...base, id: 'OBS visible/one', reviewStatus: 'submitted' as const, archivedAt: null }
    const archived = { ...base, id: 'OBS archived', reviewStatus: 'verified' as const, archivedAt: '2026-10-21T00:00:00Z' }
    const duplicate = { ...valid, id: 'OBS ambiguous' }
    const scoped = {
      ...workspace,
      estates: [...workspace.estates, otherEstate],
      observations: [valid, archived, duplicate, { ...duplicate, estate: outside },
        { ...valid, id: 'OBS crossed', estate: otherEstate }, { ...valid, id: 'OBS outside', estate: outside },
        { ...valid, id: '' }, { ...valid, id: '   ' }],
      corrections: [{ ...correction, id: 'COR visible', observation: valid },
        { ...correction, id: 'COR ambiguous' }, { ...correction, id: 'COR ambiguous', observation: { ...valid, estate: outside } },
        { ...correction, id: 'COR crossed', observation: { ...valid, estate: otherEstate } },
        { ...correction, id: 'COR outside', observation: { ...valid, estate: outside } }, { ...correction, id: '' }],
    }
    renderDashboard(async () => scoped, { queuePath: '/dev/reviews' })
    expect(await screen.findByText(/2 observations in your scope/)).toBeVisible()
    expect(within(screen.getByRole('region', { name: 'Awaiting review' })).getByText('1')).toBeVisible()
    expect(within(screen.getByRole('region', { name: 'Verified' })).getByText('1')).toBeVisible()
    expect(within(screen.getByRole('region', { name: 'Open corrections' })).getByText('1')).toBeVisible()
    expect(within(screen.getByRole('table', { name: 'Oldest awaiting review' })).getByRole('link', { name: valid.id })).toBeVisible()
    expect(within(screen.getByRole('region', { name: 'Open corrections' })).getByText('COR visible')).toBeVisible()
    expect(screen.getByRole('link', { name: /COR visible resubmitted/ })).toBeVisible()
    expect(screen.queryByText(/OBS ambiguous|OBS crossed|OBS outside|COR ambiguous|COR crossed|COR outside/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /Awaiting review/ }))
    expect(await screen.findByRole('tab', { name: /^Submitted\s*1$/, selected: true })).toBeVisible()
    expect(screen.getByRole('table', { name: 'Observations awaiting or completed review' })).toHaveTextContent(valid.id)
  })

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

describe('Dashboard navigation to Observation Review', () => {
  it.each([
    { label: 'Observation Review', linkName: 'Observation Review', destination: '/dev/reviews', tab: /^All\s*15$/ },
    { label: 'Awaiting review', linkName: /^Awaiting review\b/, destination: '/dev/reviews?status=submitted', tab: /^Submitted\s*3$/ },
    { label: 'In review', linkName: /^In review\b/, destination: '/dev/reviews?status=in_review', tab: /^In Review\s*2$/ },
    { label: 'Verified', linkName: /^Verified\b/, destination: '/dev/reviews?status=verified', tab: /^Verified\s*2$/ },
    { label: 'View queue', linkName: 'View queue', destination: '/dev/reviews?status=submitted', tab: /^Submitted\s*3$/ },
  ])('opens $destination from $label and selects the expected tab', async ({ linkName, destination, tab }) => {
    renderDashboard(undefined, { queuePath: '/dev/reviews' })

    const link = await screen.findByRole('link', { name: linkName })
    await userEvent.click(link)

    expect(await screen.findByRole('heading', { name: 'Observation Review' })).toBeVisible()
    expect(screen.getByRole('status').textContent).toBe(destination)
    expect(screen.getByRole('tab', { name: tab, selected: true })).toBeVisible()
  })

  it('navigates to the default queue path when queuePath is omitted', async () => {
    renderDashboard()

    await userEvent.click(await screen.findByRole('link', { name: 'Observation Review' }))

    expect(screen.getByRole('status').textContent).toBe('/review/queue')
  })

  it('preserves unrelated links and renders without starting review mutations when queuePath is overridden', async () => {
    const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValue(workspace)
    const { queryClient, unexpectedCall } = renderDashboard(getWorkspace, { queuePath: '/dev/reviews' })

    await screen.findByRole('heading', { name: 'Supervisor Dashboard' })
    const links = [
      { name: 'Fieldwork Assignments', href: '/assignments' },
      { name: /^Open corrections\b/, href: '/review/corrections' },
      { name: /COR-041 awaiting field worker/, href: '/review/corrections/COR-041' },
      { name: /^Active referrals\b/, href: '/review/referrals' },
    ]
    for (const { name, href } of links) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
    const oldest = within(screen.getByRole('table', { name: 'Oldest awaiting review' }))
    for (const id of ['OBS-022', 'OBS-031', 'OBS-013']) {
      const destination = `/review/observations/${id}`
      expect(oldest.getByRole('link', { name: id })).toHaveAttribute('href', destination)
      expect(oldest.getByRole('link', { name: `Review ${id}` })).toHaveAttribute('href', destination)
    }
    expect(getWorkspace).toHaveBeenCalledTimes(1)
    expect(unexpectedCall).not.toHaveBeenCalled()
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0)
  })
})
