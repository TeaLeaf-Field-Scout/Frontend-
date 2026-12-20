import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PageBreadcrumbsProvider } from '@/shared/components'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ReviewQueuePage } from '../presentation/pages/ReviewQueuePage'
import { reviewKeys } from '../presentation/services/queries'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

const clock = fixedClock('2026-10-21T10:00:00+05:30')
const queuePath = '/dev/reviews'
const tableName = 'Observations awaiting or completed review'

function renderQueue({
  entry = queuePath,
  getWorkspace = async () => workspace,
  preview = false,
}: { entry?: string; getWorkspace?: ReviewPort['getWorkspace']; preview?: boolean } = {}) {
  const unavailableOperation = vi.fn(async () => {
    throw new Error('Observation Review should only load the Review workspace')
  })
  const port: ReviewPort = {
    getWorkspace,
    getObservationReview: unavailableOperation,
    claim: unavailableOperation,
    verify: unavailableOperation,
    flag: unavailableOperation,
    requestCorrection: unavailableOperation,
    refer: unavailableOperation,
    approveCorrection: unavailableOperation,
    rejectCorrection: unavailableOperation,
    simulateRevisionApplied: unavailableOperation,
    simulateResubmission: unavailableOperation,
    recordExpertDiagnosis: unavailableOperation,
    closeExpertCase: unavailableOperation,
    quarantineDivision: unavailableOperation,
    releaseDivisionQuarantine: unavailableOperation,
    endProcess: unavailableOperation,
    exportList: unavailableOperation,
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={queryClient}>
        <ReviewContext.Provider value={{ port, clock, demo: true }}>
          <PageBreadcrumbsProvider>
            <Routes>
              <Route path={queuePath} element={<ReviewQueuePage preview={preview} />} />
              <Route path="*" element={null} />
            </Routes>
            <Location />
          </PageBreadcrumbsProvider>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { queryClient, unavailableOperation }
}

function Location() {
  const { pathname, search, hash, key } = useLocation()
  return <output aria-label="Current route" data-location-key={key}>{pathname}{search}{hash}</output>
}

function observationCells(table: HTMLElement) {
  return within(table).queryAllByRole('cell', { name: /^OBS-\d+$/ })
}

function observationIds(table: HTMLElement) {
  return observationCells(table).map((cell) => cell.textContent)
}

async function selectFilter(label: string, currentValue: string, nextValue: string) {
  await userEvent.click(screen.getByRole('combobox', { name: `${label}: ${currentValue}` }))
  const options = screen.getByRole('listbox', { name: label })
  await userEvent.click(within(options).getByRole('option', { name: nextValue }))
}

async function paginatedWorkspace() {
  const submitted = workspace.observations.find(({ id }) => id === 'OBS-013')
  if (!submitted) throw new Error('Expected OBS-013 in the dashboard workspace')
  const extraObservations = Array.from({ length: 14 }, (_, index) => ({
    ...submitted,
    id: `OBS-${101 + index}`,
  }))
  return { ...workspace, observations: [...workspace.observations, ...extraObservations] }
}

describe('Observation Review Queue', () => {
  it('uses distinct accessible tab and panel IDs for separately mounted queues', async () => {
    renderQueue()
    renderQueue()
    await waitFor(() => expect(screen.getAllByRole('tabpanel', { name: /^All\s*15$/ })).toHaveLength(2))
    const panels = screen.getAllByRole('tabpanel', { name: /^All\s*15$/ })
    expect(new Set(panels.map((panel) => panel.id)).size).toBe(2)
    for (const panel of panels) {
      const tab = document.getElementById(panel.getAttribute('aria-labelledby')!)
      expect(tab).toHaveAttribute('aria-controls', panel.id)
    }
  })

  it('associates the active tab with a named tabpanel and keeps keyboard selection and URL synchronized', async () => {
    renderQueue({ entry: `${queuePath}?status=submitted` })
    const user = userEvent.setup()
    const selected = await screen.findByRole('tab', { name: /^Submitted\s*3$/, selected: true })
    function expectPanel(tab: HTMLElement) {
      const panel = screen.getByRole('tabpanel', { name: tab.textContent! })
      expect(tab).toHaveAttribute('aria-controls', panel.id)
      expect(panel).toHaveAttribute('aria-labelledby', tab.id)
      expect(within(panel).getByRole('table', { name: tableName })).toBeVisible()
    }
    expectPanel(selected)
    const firstId = selected.id
    selected.focus()
    await user.keyboard('{ArrowRight}')
    const inReview = await screen.findByRole('tab', { name: /^In Review\s*2$/, selected: true })
    expect(inReview).toHaveFocus()
    expectPanel(inReview)
    expect(screen.getByLabelText('Current route')).toHaveTextContent('status=in_review')
    await user.keyboard('{End}')
    expectPanel(await screen.findByRole('tab', { name: /Correction Requested/, selected: true }))
    await user.keyboard('{Home}')
    expectPanel(await screen.findByRole('tab', { name: /^All\s*15$/, selected: true }))
    await user.keyboard('{ArrowRight}')
    const restored = await screen.findByRole('tab', { name: /^Submitted\s*3$/, selected: true })
    expect(restored.id).toBe(firstId)
    expect(restored).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expectPanel(await screen.findByRole('tab', { name: /^All\s*15$/, selected: true }))
  })

  it('composes changes to different filters within the same render', async () => {
    renderQueue()
    const table = await screen.findByRole('table', { name: tableName })
    fireEvent.click(screen.getByRole('combobox', { name: 'Division: All' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Source: All' }))
    const eastHills = within(screen.getByRole('listbox', { name: 'Division' })).getByRole('option', { name: 'East Hills' })
    const independent = within(screen.getByRole('listbox', { name: 'Source' })).getByRole('option', { name: 'Independent' })
    act(() => {
      eastHills.click()
      independent.click()
    })
    expect(screen.getByRole('combobox', { name: 'Division: East Hills' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Source: Independent' })).toBeVisible()
    expect(observationIds(table)).toEqual(['OBS-005', 'OBS-023', 'OBS-032', 'OBS-041'])
  })

  it('lets a reset win over a pending search edit while retaining the status and sort', async () => {
    renderQueue({ entry: `${queuePath}?status=resubmitted&q=005&sort=observation&direction=descending` })
    const table = await screen.findByRole('table', { name: tableName })
    const search = screen.getByRole('searchbox', { name: 'Search observations' })
    const reset = screen.getByRole('button', { name: 'Reset filters' })
    act(() => {
      fireEvent.change(search, { target: { value: 'OBS-999' } })
      reset.click()
    })
    expect(search).toHaveValue('')
    expect(screen.getByLabelText('Current route')).toHaveTextContent(`${queuePath}?status=resubmitted&sort=observation&direction=descending`)
    expect(observationIds(table)).toEqual(['OBS-005'])
  })

  it('renders all 15 observations on initial load', async () => {
    renderQueue()

    expect(await screen.findByRole('heading', { name: 'Observation Review' })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^All\s*15$/, selected: true })).toBeVisible()
    const table = screen.getByRole('table', { name: tableName })
    expect(observationCells(table)).toHaveLength(15)
    for (const { id } of workspace.observations) {
      expect(within(table).getByRole('cell', { name: id })).toBeVisible()
    }
  })

  it('filters to submitted observations from the URL', async () => {
    renderQueue({ entry: `${queuePath}?status=submitted` })

    const table = await screen.findByRole('table', { name: tableName })
    expect(screen.getByRole('tab', { name: /^Submitted\s*3$/, selected: true })).toBeVisible()
    expect(observationCells(table)).toHaveLength(3)
    for (const id of ['OBS-013', 'OBS-022', 'OBS-031']) {
      expect(within(table).getByRole('cell', { name: id })).toBeVisible()
    }
  })

  it('falls back to All for an invalid status parameter', async () => {
    renderQueue({ entry: `${queuePath}?status=unknown` })

    const table = await screen.findByRole('table', { name: tableName })
    expect(screen.getByRole('tab', { name: /^All\s*15$/, selected: true })).toBeVisible()
    expect(observationCells(table)).toHaveLength(15)
  })

  it('falls back safely for malformed, repeated, unavailable, and unsupported context', async () => {
    const entry = `${queuePath}?status=submitted&%73tatus=verified&q=%FF&division=DIV-001&disease=unknown&worker=unknown&source=other&captured=5&sort=disease&direction=ascending&page=-1&estate=EST-001`
    renderQueue({ entry, preview: true })
    const table = await screen.findByRole('table', { name: tableName })
    expect(observationIds(table)).toEqual(workspace.observations.map(({ id }) => id))
    expect(screen.getByRole('tab', { name: /^All\s*15$/, selected: true })).toBeVisible()
    expect(screen.getByRole('searchbox', { name: 'Search observations' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeDisabled()
    expect(within(table).getByRole('columnheader', { name: 'Observation' })).toHaveAttribute('aria-sort', 'none')
    expect(within(table).getByRole('link', { name: 'OBS-005' })).toHaveAttribute('href', `${queuePath}/observations/OBS-005`)
  })

  it('restores encoded search and keeps its exact text when building a details link', async () => {
    const search = 'Sén + & 50% #'
    const observation = { ...workspace.observations[0], fieldWorker: { id: 'TEST-WORKER', fullName: search } }
    const query = new URLSearchParams({ q: search })
    renderQueue({ entry: `${queuePath}?${query}`, preview: true, getWorkspace: async () => ({ ...workspace, observations: [observation] }) })
    const table = await screen.findByRole('table', { name: tableName })
    expect(screen.getByRole('searchbox', { name: 'Search observations' })).toHaveValue(search)
    expect(observationIds(table)).toEqual([observation.id])
    expect(within(table).getByRole('link', { name: observation.id }))
      .toHaveAttribute('href', `${queuePath}/observations/${observation.id}?${query}`)
  })

  it('clamps an out-of-range page and revalidates page and filter options after workspace changes', async () => {
    const { queryClient } = renderQueue({ entry: `${queuePath}?division=DIV-004&page=99`, getWorkspace: paginatedWorkspace, preview: true })
    const table = await screen.findByRole('table', { name: tableName })
    const pagination = within(screen.getByRole('navigation', { name: 'Pagination' }))
    expect(pagination.getByRole('button', { name: 'Page 2', current: 'page' })).toBeVisible()
    expect(within(table).getByRole('link', { name: 'OBS-114' })).toHaveAttribute('href', `${queuePath}/observations/OBS-114?division=DIV-004&page=2`)

    const changed = {
      ...workspace,
      observations: workspace.observations.filter(({ division }) => division.id !== 'DIV-004'),
      divisions: workspace.divisions.filter(({ id }) => id !== 'DIV-004'),
    }
    act(() => { queryClient.setQueryData(reviewKeys.workspace(), changed) })

    await waitFor(() => expect(observationIds(table)).toHaveLength(changed.observations.length))
    expect(screen.getByRole('combobox', { name: 'Division: All' })).toBeVisible()
    expect(pagination.getByRole('button', { name: 'Page 1', current: 'page' })).toBeVisible()
    expect(within(table).getByRole('link', { name: 'OBS-005' })).toHaveAttribute('href', `${queuePath}/observations/OBS-005`)
  })

  it('filters by observation ID after the search debounce', async () => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    expect(observationCells(table)).toHaveLength(15)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search observations' }), 'obs-022')

    await waitFor(() => expect(observationCells(table)).toHaveLength(1))
    expect(within(table).getByRole('cell', { name: 'OBS-022' })).toBeVisible()
  })

  it('resets the search and restores the default filters', async () => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    const search = screen.getByRole('searchbox', { name: 'Search observations' })
    const reset = screen.getByRole('button', { name: 'Reset filters' })
    expect(reset).toBeDisabled()
    await userEvent.click(screen.getByRole('combobox', { name: 'Captured: Last 30 days' }))
    await userEvent.click(screen.getByRole('option', { name: 'All dates' }))
    await userEvent.type(search, 'OBS-022')
    await waitFor(() => expect(observationCells(table)).toHaveLength(1))
    expect(reset).toBeEnabled()

    await userEvent.click(reset)

    expect(search).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Captured: Last 30 days' })).toBeVisible()
    expect(reset).toBeDisabled()
    await waitFor(() => expect(observationCells(table)).toHaveLength(15))
  })

  it('links the resubmitted observation once without an Actions column or a mutation', async () => {
    const entry = `${queuePath}?status=resubmitted`
    const { queryClient, unavailableOperation } = renderQueue({ entry, preview: true })
    const observation = await screen.findByRole('link', { name: 'OBS-005' })
    const table = screen.getByRole('table', { name: tableName })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4)
    for (const name of ['Observation', 'Division', 'Field worker', 'Review status']) {
      expect(within(table).getByRole('columnheader', { name })).toBeVisible()
    }
    const row = within(table).getByRole('row', { name: /OBS-005/ })
    expect(within(row).getAllByRole('link')).toEqual([observation])
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(row).not.toHaveAttribute('tabindex')
    expect(observation).toHaveAttribute('href', `${queuePath}/observations/OBS-005?status=resubmitted`)
    await userEvent.click(observation)

    expect(unavailableOperation).not.toHaveBeenCalled()
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0)
    expect(screen.getByRole('status', { name: 'Current route' })).toHaveTextContent(`${queuePath}/observations/OBS-005?status=resubmitted`)
  })

  it('excludes archived observations and counts them in Observation History', async () => {
    renderQueue({
      getWorkspace: async () => ({
        ...workspace,
        observations: workspace.observations.map((observation) =>
          observation.id === 'OBS-006'
            ? { ...observation, finalisedAt: '2026-10-19T09:00:00+05:30', archivedAt: '2026-10-20T09:00:00+05:30' }
            : observation,
        ),
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    expect(screen.getByText(/\b14 observations\b.*\b1 in Observation History\b/)).toBeVisible()
    expect(screen.getByRole('tab', { name: /^All\s*14$/, selected: true })).toBeVisible()
    expect(observationCells(table)).toHaveLength(14)
    expect(within(table).queryByRole('cell', { name: 'OBS-006' })).not.toBeInTheDocument()
  })

  it('shows the loading state while the workspace request is pending', () => {
    renderQueue({ getWorkspace: () => new Promise(() => {}) })

    expect(screen.getByLabelText('Loading observation review')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('table', { name: tableName })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /No observations/ })).not.toBeInTheDocument()
  })

  it('shows an error and loads the queue on retry', async () => {
    const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
      .mockRejectedValueOnce(new Error('Workspace unavailable'))
      .mockResolvedValueOnce(workspace)
    renderQueue({ getWorkspace })

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: /No observations/ })).not.toBeInTheDocument()
    expect(getWorkspace).toHaveBeenCalledTimes(1)
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))

    const table = await screen.findByRole('table', { name: tableName })
    expect(observationCells(table)).toHaveLength(15)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(getWorkspace).toHaveBeenCalledTimes(2)
  })

  it('shows the empty state when the workspace has no observations', async () => {
    renderQueue({
      getWorkspace: async () => ({
        ...workspace,
        observations: [],
        corrections: [],
        referrals: [],
        quarantine: [],
        divisionQuarantines: [],
        followUpObservationIds: [],
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    expect(screen.getByRole('tab', { name: /^All\s*0$/, selected: true })).toBeVisible()
    expect(within(table).getByRole('heading', { name: 'No observations available in your current workspace' })).toBeVisible()
    expect(observationCells(table)).toHaveLength(0)
  })

  it('does not count or display records outside the current estate and division pair', async () => {
    const original = workspace.observations.find(({ id }) => id === 'OBS-005')!
    const otherEstate = { id: 'EST-OTHER', name: 'Other Estate' }
    renderQueue({
      entry: `${queuePath}?status=resubmitted&q=OBS-005`,
      getWorkspace: async () => ({
        ...workspace,
        estates: [...workspace.estates, otherEstate],
        observations: [{ ...original, estate: otherEstate }],
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    expect(within(table).getByRole('heading', { name: 'No observations available in your current workspace' })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Resubmitted\s*0$/, selected: true })).toBeVisible()
    expect(observationCells(table)).toHaveLength(0)
  })

  it('treats an authorized workspace with only archived observations as empty for review', async () => {
    renderQueue({
      getWorkspace: async () => ({
        ...workspace,
        observations: [{ ...workspace.observations[0], archivedAt: '2026-10-20T09:00:00+05:30' }],
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    expect(within(table).getByRole('heading', { name: 'No observations available in your current workspace' })).toBeVisible()
    expect(screen.getByText(/1 in Observation History/)).toBeVisible()
    expect(observationCells(table)).toHaveLength(0)
  })

  it.each(['', '&q=OBS-999&division=DIV-005'])('identifies an empty status with query suffix "%s"', async (suffix) => {
    renderQueue({
      entry: `${queuePath}?status=resubmitted${suffix}`,
      getWorkspace: async () => ({
        ...workspace,
        observations: workspace.observations.filter(({ reviewStatus }) => reviewStatus !== 'resubmitted'),
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    expect(within(table).getByRole('heading', { name: 'No observations match the selected status' })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Resubmitted\s*0$/, selected: true })).toBeVisible()
    expect(observationCells(table)).toHaveLength(0)
  })

  it('shows the count for each review status tab', async () => {
    renderQueue()

    const tabs = await screen.findByRole('tablist', { name: 'Review status' })
    const counts = {
      All: 15,
      Submitted: 3,
      'In Review': 2,
      Verified: 2,
      Flagged: 3,
      Referred: 1,
      Resubmitted: 1,
      Decision: 2,
      'Correction Requested': 1,
    }
    expect(within(tabs).getAllByRole('tab')).toHaveLength(Object.keys(counts).length)
    for (const [label, count] of Object.entries(counts)) {
      expect(within(tabs).getByRole('tab', { name: new RegExp(`^${label}\\s*${count}$`) })).toBeVisible()
    }
  })

  it('updates the selected status and URL when changing tabs', async () => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    const location = screen.getByRole('status', { name: 'Current route' })
    const all = screen.getByRole('tab', { name: /^All\s*15$/, selected: true })
    const inReview = screen.getByRole('tab', { name: /^In Review\s*2$/, selected: false })
    await userEvent.click(inReview)

    expect(inReview).toHaveAttribute('aria-selected', 'true')
    expect(all).toHaveAttribute('aria-selected', 'false')
    expect(location.textContent).toBe(`${queuePath}?status=in_review`)
    expect(observationIds(table)).toEqual(['OBS-014', 'OBS-033'])

    await userEvent.click(all)

    expect(all).toHaveAttribute('aria-selected', 'true')
    expect(location.textContent).toBe(queuePath)
    expect(observationCells(table)).toHaveLength(15)
  })

  it('searches by field worker name regardless of case', async () => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search observations' }), 'rAvInDu kUmArA')

    await waitFor(() => expect(observationIds(table)).toEqual(['OBS-006', 'OBS-015', 'OBS-024', 'OBS-033', 'OBS-042']))
  })

  it.each([
    { label: 'Division', option: 'Riverbank', ids: ['OBS-004', 'OBS-013', 'OBS-022', 'OBS-031', 'OBS-040'] },
    { label: 'Disease', option: 'Brown blight', ids: ['OBS-015', 'OBS-023', 'OBS-031'] },
    { label: 'Field worker', option: 'Ravindu Kumara', ids: ['OBS-006', 'OBS-015', 'OBS-024', 'OBS-033', 'OBS-042'] },
  ])('filters by $label when selecting $option', async ({ label, option, ids }) => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    await selectFilter(label, 'All', option)

    expect(screen.getByRole('combobox', { name: `${label}: ${option}` })).toBeVisible()
    expect(observationIds(table)).toEqual(ids)
  })

  it('filters task-linked and independent observations by source', async () => {
    renderQueue()

    const table = await screen.findByRole('table', { name: tableName })
    const taskLinked = ['OBS-014', 'OBS-024']
    await selectFilter('Source', 'All', 'Task-linked')
    expect(observationIds(table)).toEqual(taskLinked)

    await selectFilter('Source', 'Task-linked', 'Independent')
    const independent = workspace.observations.map(({ id }) => id).filter((id) => !taskLinked.includes(id))
    expect(observationIds(table)).toEqual(independent)
  })

  it('includes the exact 7-day and 30-day cutoffs and shows older observations under All dates', async () => {
    const [atSevenDays, olderThanSevenDays, atThirtyDays, olderThanThirtyDays] = workspace.observations
    renderQueue({
      getWorkspace: async () => ({
        ...workspace,
        observations: [
          { ...atSevenDays, capturedAt: '2026-10-14T10:00:00+05:30' },
          { ...olderThanSevenDays, capturedAt: '2026-10-14T09:59:59.999+05:30' },
          { ...atThirtyDays, capturedAt: '2026-09-21T10:00:00+05:30' },
          { ...olderThanThirtyDays, capturedAt: '2026-09-21T09:59:59.999+05:30' },
        ],
      }),
    })

    const table = await screen.findByRole('table', { name: tableName })
    const lastThirtyDays = [atSevenDays.id, olderThanSevenDays.id, atThirtyDays.id]
    expect(screen.getByRole('combobox', { name: 'Captured: Last 30 days' })).toBeVisible()
    expect(observationIds(table)).toEqual(lastThirtyDays)

    await selectFilter('Captured', 'Last 30 days', 'Last 7 days')
    expect(observationIds(table)).toEqual([atSevenDays.id])

    await selectFilter('Captured', 'Last 7 days', 'All dates')
    expect(observationIds(table)).toEqual([...lastThirtyDays, olderThanThirtyDays.id])

    await selectFilter('Captured', 'All dates', 'Last 30 days')
    expect(observationIds(table)).toEqual(lastThirtyDays)
  })

  it('combines filters and resets them while preserving the selected status', async () => {
    renderQueue({ entry: `${queuePath}?status=submitted` })

    const table = await screen.findByRole('table', { name: tableName })
    const search = screen.getByRole('searchbox', { name: 'Search observations' })
    await selectFilter('Division', 'All', 'Riverbank')
    await selectFilter('Disease', 'All', 'Grey blight')
    await selectFilter('Field worker', 'All', 'Hiruni Nadeesha')
    await selectFilter('Source', 'All', 'Independent')
    await selectFilter('Captured', 'Last 30 days', 'All dates')
    expect(observationIds(table)).toEqual(['OBS-022'])

    await userEvent.type(search, 'OBS-013')
    await waitFor(() => expect(observationCells(table)).toHaveLength(0))

    const reset = screen.getByRole('button', { name: 'Reset filters' })
    await userEvent.click(reset)

    expect(search).toHaveValue('')
    for (const name of ['Division: All', 'Disease: All', 'Field worker: All', 'Source: All', 'Captured: Last 30 days']) {
      expect(screen.getByRole('combobox', { name })).toBeVisible()
    }
    expect(reset).toBeDisabled()
    expect(screen.getByRole('tab', { name: /^Submitted\s*3$/, selected: true })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Current route' }).textContent).toBe(`${queuePath}?status=submitted`)
    await waitFor(() => expect(observationIds(table)).toEqual(['OBS-013', 'OBS-022', 'OBS-031']))
  })

  it('sorts observation IDs in ascending and descending order', async () => {
    renderQueue({ getWorkspace: async () => ({ ...workspace, observations: workspace.observations.toReversed() }) })

    const table = await screen.findByRole('table', { name: tableName })
    const column = within(table).getByRole('columnheader', { name: 'Observation' })
    const sortButton = within(column).getByRole('button', { name: 'Observation' })
    const ascending = workspace.observations.map(({ id }) => id).sort()
    expect(column).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(sortButton)
    expect(column).toHaveAttribute('aria-sort', 'ascending')
    expect(observationIds(table)).toEqual(ascending)

    await userEvent.click(sortButton)
    expect(column).toHaveAttribute('aria-sort', 'descending')
    expect(observationIds(table)).toEqual(ascending.toReversed())
  })

  it('shows 15 observations per page and navigates between pages', async () => {
    renderQueue({ getWorkspace: paginatedWorkspace })

    const table = await screen.findByRole('table', { name: tableName })
    const pagination = within(screen.getByRole('navigation', { name: 'Pagination' }))
    const previous = pagination.getByRole('button', { name: 'Previous page' })
    const next = pagination.getByRole('button', { name: 'Next page' })
    const firstPage = workspace.observations.map(({ id }) => id)
    expect(observationIds(table)).toEqual(firstPage)
    expect(previous).toBeDisabled()
    expect(next).toBeEnabled()

    await userEvent.click(next)
    expect(pagination.getByRole('button', { name: 'Page 2', current: 'page' })).toBeVisible()
    expect(pagination.getByText('Showing 16–29 of 29 observations')).toBeVisible()
    expect(observationIds(table)).toEqual(Array.from({ length: 14 }, (_, index) => `OBS-${101 + index}`))
    expect(next).toBeDisabled()

    await userEvent.click(previous)
    expect(pagination.getByRole('button', { name: 'Page 1', current: 'page' })).toBeVisible()
    expect(observationIds(table)).toEqual(firstPage)
  })

  it('returns to page 1 after changing a filter with two pages of matches', async () => {
    renderQueue({ getWorkspace: paginatedWorkspace })

    const table = await screen.findByRole('table', { name: tableName })
    const pagination = within(screen.getByRole('navigation', { name: 'Pagination' }))
    await userEvent.click(pagination.getByRole('button', { name: 'Page 2' }))
    expect(pagination.getByRole('button', { name: 'Page 2', current: 'page' })).toBeVisible()

    await selectFilter('Division', 'All', 'Riverbank')

    expect(pagination.getByRole('button', { name: 'Page 1', current: 'page' })).toBeVisible()
    expect(pagination.getByRole('button', { name: 'Page 2' })).toBeEnabled()
    expect(pagination.getByText('Showing 1–15 of 19 observations')).toBeVisible()
    expect(within(table).getByRole('cell', { name: 'OBS-004' })).toBeVisible()
  })

  it('returns to page 1 after changing to a status tab with two pages of matches', async () => {
    renderQueue({ getWorkspace: paginatedWorkspace })

    const table = await screen.findByRole('table', { name: tableName })
    const pagination = within(screen.getByRole('navigation', { name: 'Pagination' }))
    await userEvent.click(pagination.getByRole('button', { name: 'Page 2' }))
    expect(pagination.getByRole('button', { name: 'Page 2', current: 'page' })).toBeVisible()

    await userEvent.click(screen.getByRole('tab', { name: /^Submitted\s*17$/ }))

    expect(pagination.getByRole('button', { name: 'Page 1', current: 'page' })).toBeVisible()
    expect(pagination.getByRole('button', { name: 'Page 2' })).toBeEnabled()
    expect(pagination.getByText('Showing 1–15 of 17 observations')).toBeVisible()
    expect(within(table).getByRole('cell', { name: 'OBS-013' })).toBeVisible()
  })

  it('shows empty results when selected filters have no matches in a populated workspace', async () => {
    renderQueue({ entry: `${queuePath}?status=submitted` })

    const table = await screen.findByRole('table', { name: tableName })
    expect(observationCells(table)).toHaveLength(3)
    await selectFilter('Source', 'All', 'Task-linked')

    expect(within(table).getByRole('heading', { name: 'No observations match these filters' })).toBeVisible()
    expect(observationCells(table)).toHaveLength(0)
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Submitted\s*3$/, selected: true })).toBeVisible()
  })
})
