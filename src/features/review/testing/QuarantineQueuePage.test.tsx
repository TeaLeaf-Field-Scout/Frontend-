import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import type { QuarantineItem, ReviewWorkspace } from '../domain/models'
import { attentionItems } from '../domain/rules'
import { divisionQuarantinePath, quarantinePath } from '../dev/reviewPreviewPaths'
import { DivisionOperationalQuarantinePage } from '../presentation/pages/DivisionOperationalQuarantinePage'
import { QuarantineQueuePage } from '../presentation/pages/QuarantineQueuePage'
import { QuarantineRecordPage } from '../presentation/pages/QuarantineRecordPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'

const recorded = workspace.quarantine[0]

function renderQueue(getWorkspace: ReviewPort['getWorkspace'] = async () => workspace, path = quarantinePath) {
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
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={divisionQuarantinePath} element={<DivisionOperationalQuarantinePage />} />
              <Route path={quarantinePath} element={<QuarantineQueuePage />} />
              <Route path={`${quarantinePath}/:quarantineId`} element={<QuarantineRecordPage />} />
            </Routes>
          </MemoryRouter>
      </ReviewContext.Provider>
    </QueryClientProvider>,
  )
  return { unavailable, client }
}

it('shows only four queue columns and refreshes without writes', async () => {
  const baseline = structuredClone(workspace)
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValue(workspace)
  const { unavailable, client } = renderQueue(getWorkspace)
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Record', 'Division', 'Quarantined', 'State'])
  for (const text of ['QUA-002', 'Riverbank', 'Released pending ingest', '11 Oct 2026']) {
    expect(within(table).getByText(text)).toBeVisible()
  }
  expect(within(table).queryByText(/QDEVOBS|scope mismatch|QDEC/)).not.toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Released pending ingest' })).getByText('1')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  expect(within(table).getByRole('link', { name: 'QUA-002' })).toHaveAttribute('href', `${quarantinePath}/QUA-002`)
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
  expect(within(table).getByText('Not recorded')).toBeVisible()
  expect(within(table).queryByText(/QDEC|Release/)).not.toBeInTheDocument()
})

it('shows zero summaries and an empty state for an empty workspace projection', async () => {
  renderQueue(async () => ({ ...workspace, quarantine: [] }))
  expect(await screen.findByText('No quarantined items in your scope')).toBeVisible()
  expect(screen.getByText('No quarantined items in your scope').closest('td')).toHaveAttribute('colspan', '4')
  for (const name of ['Pending decision', 'Released pending ingest', 'Ingest retry required', 'Rejected']) {
    expect(within(screen.getByRole('region', { name })).getByText('0')).toBeVisible()
  }
})

it('keeps removed intake and decision information in read-only Record Details', async () => {
  renderQueue(async () => ({ ...workspace, quarantine: [{ ...recorded, ingestReceipt: 'Recorded receipt' }] }))
  await userEvent.click(await screen.findByRole('link', { name: 'QUA-002' }))
  expect(await screen.findByRole('heading', { name: 'Quarantine Record QUA-002' })).toBeVisible()
  for (const text of ['QDEVOBS-002', 'Riverbend Tea Estate', 'Demo offline scope mismatch', 'Recorded receipt',
    /11 Oct 2026.*08:00/, 'QDEC-002', 'Synthetic supervisor decision']) {
    expect(screen.getByText(text)).toBeVisible()
  }
  await userEvent.click(screen.getByRole('link', { name: 'Back to quarantine queue' }))
  expect(await screen.findByRole('table', { name: 'Quarantined offline items' })).toBeVisible()
})

it('leaves duplicate and invalid record IDs unlinked', async () => {
  renderQueue(async () => ({ ...workspace, quarantine: [recorded, { ...recorded }, { ...recorded, id: '..' }] }))
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getAllByText('QUA-002')).toHaveLength(2)
  expect(within(table).getByText('..')).toBeVisible()
  expect(within(table).queryByRole('link')).not.toBeInTheDocument()
})

it('renders missing and malformed record IDs as unlinked without losing a valid record', async () => {
  const withoutId: Partial<QuarantineItem> = { ...recorded }
  delete withoutId.id
  // Exercise malformed runtime inputs without changing the workspace contract.
  const malformed = [
    withoutId,
    ...[undefined, null, '', '   ', 42, {}, false].map((id) => ({ ...recorded, id })),
    { ...recorded, id: '\uD800' },
    { ...recorded, id: ` ${recorded.id} ` },
  ] as unknown as QuarantineItem[]
  renderQueue(async () => ({ ...workspace, quarantine: [...malformed, recorded] }))
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getAllByText('Not recorded')).toHaveLength(8)
  const paddedRow = within(table).getAllByRole('row').at(-2)!
  expect(within(paddedRow).getAllByRole('cell')[0].textContent).toBe(` ${recorded.id} `)
  expect(within(paddedRow).queryByRole('link')).not.toBeInTheDocument()
  expect(within(table).getAllByRole('link')).toHaveLength(1)
  await userEvent.click(within(table).getByRole('link', { name: recorded.id }))
  expect(await screen.findByRole('heading', { name: `Quarantine Record ${recorded.id}` })).toBeVisible()
})

it.each<[string, ReviewWorkspace, QuarantineItem[]]>([
  ['duplicate', workspace, [recorded, { ...recorded }]],
  ['out of scope', { ...workspace, divisions: [] }, [recorded]],
])('rejects a direct %s record lookup', async (_label, scopedWorkspace, quarantine) => {
  renderQueue(async () => ({ ...scopedWorkspace, quarantine }), `${quarantinePath}/QUA-002`)
  expect(await screen.findByText('Quarantine record unavailable')).toBeVisible()
  expect(screen.queryByText('QDEVOBS-002')).not.toBeInTheDocument()
})

it.each(['   ', ` ${recorded.id} `, 'QUA/002', 'QUA%002'])(
  'rejects a direct lookup for the recorded but invalid ID "%s"',
  async (id) => {
    renderQueue(async () => ({ ...workspace, quarantine: [{ ...recorded, id }, recorded] }),
      `${quarantinePath}/${encodeURIComponent(id)}`)
    expect(await screen.findByText('Quarantine record unavailable')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Intake record' })).not.toBeInTheDocument()
  },
)

it('resolves only the in-scope record when the same ID appears under a mismatched estate and division', async () => {
  const otherEstate = { id: 'EST-OTHER', name: 'Other estate' }
  const wrongPair = { ...recorded, estate: otherEstate, deviceObservationId: 'OUTSIDE-INTAKE' }
  renderQueue(async () => ({
    ...workspace,
    estates: [...workspace.estates, otherEstate],
    quarantine: [wrongPair, recorded],
  }))
  const table = await screen.findByRole('table', { name: 'Quarantined offline items' })
  expect(within(table).getAllByRole('cell', { name: recorded.id })).toHaveLength(1)
  await userEvent.click(within(table).getByRole('link', { name: recorded.id }))
  expect(await screen.findByText(recorded.deviceObservationId)).toBeVisible()
  expect(screen.queryByText(wrongPair.deviceObservationId)).not.toBeInTheDocument()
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

it('shows an unknown record as unavailable with a link back to the queue', async () => {
  renderQueue(undefined, `${quarantinePath}/QUA-UNKNOWN`)
  expect(await screen.findByText('Quarantine record unavailable')).toBeVisible()
  expect(screen.queryByText(recorded.deviceObservationId)).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to quarantine queue' })).toHaveAttribute('href', quarantinePath)
})

it('shows Details loading and retries its failed workspace read', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(workspace)
  const { unavailable } = renderQueue(getWorkspace, `${quarantinePath}/${recorded.id}`)
  expect(screen.getByLabelText('Loading quarantine record')).toHaveAttribute('aria-busy', 'true')
  const error = await screen.findByRole('alert')
  expect(within(error).getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Intake record' })).not.toBeInTheDocument()
  await userEvent.click(within(error).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: `Quarantine Record ${recorded.id}` })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(unavailable).not.toHaveBeenCalled()
})

it('shows absent decision and receipt as not recorded on Details', async () => {
  const record: QuarantineItem = { ...recorded, decision: null, ingestReceipt: null }
  renderQueue(async () => ({ ...workspace, quarantine: [record] }), `${quarantinePath}/${record.id}`)
  const decision = await screen.findByRole('heading', { name: 'Recorded decision' })
  expect(decision.closest('section')).toHaveTextContent('Not recorded')
  expect(screen.getByText('Ingest receipt').nextElementSibling).toHaveTextContent('Not recorded')
})

it('keeps a recorded Review release independent of pending Capture state and a missing receipt', async () => {
  const record: QuarantineItem = { ...recorded, state: 'pending_decision', ingestReceipt: null }
  const preview = { ...workspace, quarantine: [record] }
  const before = structuredClone(preview)
  const { unavailable, client } = renderQueue(async () => preview, `${quarantinePath}/${record.id}`)
  expect(await screen.findByText('Pending decision')).toBeVisible()
  const decision = screen.getByRole('heading', { name: 'Recorded decision' }).closest('section')
  expect(decision).toHaveTextContent('Release')
  expect(decision).toHaveTextContent('QDEC-002')
  expect(screen.getByText('Ingest receipt').nextElementSibling).toHaveTextContent('Not recorded')
  expect(screen.queryByText(/released pending ingest|ingest(?:ed|ion) success|observation created/i)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /release|reject|retry ingest|restore|decide/i })).not.toBeInTheDocument()
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
  expect(preview).toEqual(before)
})

it('keeps both empty quarantine surfaces reachable without mixing record collections', async () => {
  const { unavailable } = renderQueue(async () => ({ ...workspace, quarantine: [], divisionQuarantines: [] }), divisionQuarantinePath)
  const user = userEvent.setup()
  expect(await screen.findByText('No division quarantine records available')).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Released pending ingest' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Ingestion quarantine' }))
  expect(await screen.findByText('No quarantined items in your scope')).toBeVisible()
  expect(screen.queryByRole('table', { name: 'Division operational status' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Operational quarantine' }))
  expect(await screen.findByText('No division quarantine records available')).toBeVisible()
  expect(unavailable).not.toHaveBeenCalled()
})
