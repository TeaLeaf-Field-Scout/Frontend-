import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { correctionQueuePath } from '../dev/reviewPreviewPaths'
import { CorrectionQueuePage } from '../presentation/pages/CorrectionQueuePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

function Location() {
  return <output aria-label="Selected URL query">{useLocation().search}</output>
}

function renderQueue(search = '', getWorkspace: ReviewPort['getWorkspace'] = async () => workspace) {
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
    <MemoryRouter initialEntries={[correctionQueuePath + search]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <CorrectionQueuePage />
          <Location />
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return unavailable
}

function correctionIds(table: HTMLElement) {
  return within(table).queryAllByRole('cell', { name: /^COR-\d+$/ }).map((cell) => cell.textContent)
}

describe('Correction Queue', () => {
  it('counts only unique scoped corrections and preserves a valid opaque identity when its observation is missing', async () => {
    const base = workspace.corrections[0]
    const id = 'COR opaque/one'
    const otherEstate = { id: 'other estate', name: 'Other' }
    const outside = { id: 'outside', name: 'Outside' }
    const unavailable = renderQueue('', async () => ({
      ...workspace,
      estates: [...workspace.estates, otherEstate],
      observations: [],
      corrections: [{ ...base, id, status: 'requested' },
        { ...base, id: 'duplicate' }, { ...base, id: 'duplicate', observation: { ...base.observation, estate: outside } },
        { ...base, id: 'crossed', observation: { ...base.observation, estate: otherEstate } },
        { ...base, id: 'outside', observation: { ...base.observation, estate: outside } },
        { ...base, id: '' }, { ...base, id: '  ' }],
    }))
    const table = await screen.findByRole('table', { name: 'Correction requests' })
    expect(screen.getByRole('tab', { name: /^Open\s*1$/, selected: true })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Requested\s*1$/ })).toBeVisible()
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(within(table).getByRole('link', { name: id })).toHaveAttribute('href', `${correctionQueuePath}/${encodeURIComponent(id)}`)
    expect(within(table).getAllByRole('link')).toHaveLength(1)
    expect(unavailable).not.toHaveBeenCalled()
  })

  it('defaults to Open and renders the two existing correction records and lifecycle counts', async () => {
    renderQueue()
    expect(screen.getByRole('heading', { name: 'Correction Queue' })).toBeVisible()
    const table = await screen.findByRole('table', { name: 'Correction requests' })
    expect(screen.getByRole('tab', { name: /^Open\s*2$/, selected: true })).toBeVisible()
    expect(correctionIds(table)).toEqual(['COR-005', 'COR-041'])
    expect(within(table).getByRole('cell', { name: '2 (pending)' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Correction lifecycle' })).toBeVisible()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Requested1', 'Resubmitted1', 'Approved0', 'Applied0',
    ])
  })

  it('uses the URL status and keeps tab counts independent of the filter', async () => {
    const user = userEvent.setup()
    renderQueue('?status=requested')
    const table = await screen.findByRole('table', { name: 'Correction requests' })
    expect(screen.getByRole('tab', { name: /^Requested\s*1$/, selected: true })).toBeVisible()
    expect(correctionIds(table)).toEqual(['COR-041'])
    await user.click(screen.getByRole('tab', { name: /^Resubmitted\s*1$/ }))
    expect(correctionIds(table)).toEqual(['COR-005'])
    expect(screen.getByRole('tab', { name: /^Requested\s*1$/ })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Open\s*2$/ })).toBeVisible()
    expect(screen.getByLabelText('Selected URL query')).toHaveTextContent('?status=resubmitted')
    await user.click(screen.getByRole('tab', { name: /^Open\s*2$/ }))
    expect(screen.getByLabelText('Selected URL query')).toBeEmptyDOMElement()
  })

  it('falls back to Open for an invalid status', async () => {
    renderQueue('?status=cancelled')
    expect(await screen.findByRole('tab', { name: /^Open\s*2$/, selected: true })).toBeVisible()
  })

  it('sorts correction identifiers and never offers or invokes unavailable actions', async () => {
    const user = userEvent.setup()
    const unavailable = renderQueue()
    const table = await screen.findByRole('table', { name: 'Correction requests' })
    const sort = within(table).getByRole('button', { name: 'Correction' })
    await user.click(sort)
    expect(correctionIds(table)).toEqual(['COR-005', 'COR-041'])
    await user.click(sort)
    expect(correctionIds(table)).toEqual(['COR-041', 'COR-005'])
    await user.click(screen.getByRole('tab', { name: /^Resubmitted\s*1$/ }))
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'COR-005' })).toHaveAttribute('href', `${correctionQueuePath}/COR-005?status=resubmitted`)
    expect(screen.queryByRole('button', { name: /export|compare|approve|reject|decide/i })).not.toBeInTheDocument()
    expect(unavailable).not.toHaveBeenCalled()
  })

  it('shows an empty filtered result in a populated workspace', async () => {
    renderQueue('?status=approved')
    expect(await screen.findByText('No corrections match this status')).toBeVisible()
  })

  it('shows an empty workspace and zero Open requests', async () => {
    renderQueue('', async () => ({ ...workspace, corrections: [] }))
    expect(await screen.findByText('No correction requests in this workspace')).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Open\s*0$/, selected: true })).toBeVisible()
  })

  it('shows a loading state while the workspace is pending', () => {
    renderQueue('', () => new Promise(() => {}))
    expect(screen.getByLabelText('Loading correction queue')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('retries a failed workspace read', async () => {
    const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
      .mockRejectedValueOnce(new Error('Workspace unavailable'))
      .mockResolvedValueOnce(workspace)
    const unavailable = renderQueue('', getWorkspace)
    const alert = await screen.findByRole('alert')
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('table', { name: 'Correction requests' })).toBeVisible()
    expect(getWorkspace).toHaveBeenCalledTimes(2)
    expect(unavailable).not.toHaveBeenCalled()
  })
})
