import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import type { QuarantineItem, ReviewWorkspace } from '../domain/models'
import { attentionItems } from '../domain/rules'
import { QuarantineQueuePage } from '../presentation/pages/QuarantineQueuePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

const recorded = workspace.quarantine[0]

function renderQueue(getWorkspace: ReviewPort['getWorkspace'] = async () => workspace) {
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
    <QueryClientProvider client={client}>
      <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
        <QuarantineQueuePage />
      </ReviewContext.Provider>
    </QueryClientProvider>,
  )
  return { unavailable, client }
}

it('shows the recorded intake, state and decision and refreshes without writes or record links', async () => {
  const baseline = structuredClone(workspace)
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValue(workspace)
  const { unavailable, client } = renderQueue(getWorkspace)
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  for (const text of ['QUA-002', 'QDEVOBS-002', 'Demo offline scope mismatch', 'Released pending ingest', /QDEC-002/, /Synthetic supervisor decision/, /11 Oct 2026.*08:00/]) {
    expect(within(table).getByText(text)).toBeVisible()
  }
  expect(within(table).getByText('Not recorded')).toBeVisible()
  expect(within(screen.getByRole('region', { name: 'Released pending ingest' })).getByText('1')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
  expect(workspace).toEqual(baseline)
})

it('uses the same estate/division projection as Dashboard attention and retains legacy workspace order', async () => {
  const pending: QuarantineItem = { ...recorded, id: 'QUA-PENDING', state: 'pending_decision', decision: null }
  const outsideEstate = { ...pending, id: 'QUA-OUTSIDE', estate: { id: 'OUTSIDE', name: 'Other estate' } }
  const outsideDivision = { ...pending, id: 'QUA-DIVISION', division: { id: 'OUTSIDE', name: 'Other division' } }
  const mixed: ReviewWorkspace = { ...workspace, quarantine: [pending, outsideEstate, recorded, outsideDivision] }
  renderQueue(async () => mixed)
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getAllByRole('cell', { name: /^QUA-/ }).map((cell) => cell.textContent)).toEqual(['QUA-PENDING', 'QUA-002'])
  expect(within(screen.getByRole('region', { name: 'Pending decision' })).getByText('1')).toBeVisible()
  expect(attentionItems(mixed).filter(({ id }) => id.startsWith('QUA-')).map(({ id }) => id)).toEqual(['QUA-PENDING', 'QUA-002'])
  expect(within(table).queryByRole('button')).not.toBeInTheDocument()
})

it('shows unknown state and unavailable values without inferring a decision', async () => {
  const incomplete = { ...recorded, state: 'unknown' as QuarantineItem['state'], capturedAt: '', quarantinedAt: 'invalid',
    deviceObservationId: '', reason: '', decision: null }
  renderQueue(async () => ({ ...workspace, quarantine: [incomplete] }))
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getByText('Unknown state')).toBeVisible()
  expect(within(table).getAllByText('Not recorded')).toHaveLength(6)
  expect(within(table).queryByText(/QDEC|Release/)).not.toBeInTheDocument()
})

it('shows zero summaries and an empty state for an empty workspace projection', async () => {
  renderQueue(async () => ({ ...workspace, quarantine: [] }))
  expect(await screen.findByText('No quarantined items in your scope')).toBeVisible()
  for (const name of ['Pending decision', 'Released pending ingest', 'Ingest retry required', 'Rejected']) {
    expect(within(screen.getByRole('region', { name })).getByText('0')).toBeVisible()
  }
})

it('shows loading and retries an unsuccessful workspace read', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(workspace)
  renderQueue(getWorkspace)
  expect(screen.getByLabelText('Loading ingestion quarantine queue')).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('table', { name: 'Quarantined offline items' })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
})
