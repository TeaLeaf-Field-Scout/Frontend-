import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import type { DivisionQuarantine, ReviewWorkspace } from '../domain/models'
import { DivisionOperationalQuarantinePage } from '../presentation/pages/DivisionOperationalQuarantinePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'

const estate = dashboardWorkspace.estates[0]
const division = dashboardWorkspace.divisions[0]

const record: DivisionQuarantine = {
  id: 'DQ-TEST', estate, division, observationId: 'OBS-TEST',
  caseId: null, referralId: null, disease: null, severity: null, reason: 'Private fixture reason',
  policy: 'Restricted Operations', status: 'Active', release: null, operationalStatus: 'restricted',
  initiatedBy: 'Fixture actor', initiatedAt: '2026-10-06T20:30:00.123Z',
  assignments: [], history: [], diagnosis: null,
}

function renderOverview(getWorkspace: ReviewPort['getWorkspace'] = async () => dashboardWorkspace) {
  const unavailable = vi.fn(async () => { throw new Error('Unexpected operation') })
  const port: ReviewPort = {
    getWorkspace, getObservationReview: unavailable,
    claim: unavailable, verify: unavailable, flag: unavailable, requestCorrection: unavailable, refer: unavailable,
    approveCorrection: unavailable, rejectCorrection: unavailable, simulateRevisionApplied: unavailable,
    simulateResubmission: unavailable, recordExpertDiagnosis: unavailable, closeExpertCase: unavailable,
    quarantineDivision: unavailable, releaseDivisionQuarantine: unavailable, endProcess: unavailable, exportList: unavailable,
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <DivisionOperationalQuarantinePage />
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { client, unavailable }
}

it('reads recorded division status even when the separate operational record collection is empty', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValue(dashboardWorkspace)
  const { client, unavailable } = renderOverview(getWorkspace)
  const divisions = await screen.findByRole('table', { name: 'Division operational status' })
  expect(within(divisions).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
    'Division', 'Estate', 'Operational status',
  ])
  expect(within(divisions).getAllByText('Normal Operations')).toHaveLength(3)
  expect(screen.getByText('No division quarantine records available')).toBeVisible()
  expect(screen.getByText(/Operational assignment submission and release actions are unavailable/)).toBeVisible()
  expect(screen.queryByText(/QUA-002|Released pending ingest/)).not.toBeInTheDocument()
  expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Refresh' })])
  expect(getWorkspace).toHaveBeenCalledTimes(1)
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
})

it('displays recorded current and historical statuses independently, with validated dates', async () => {
  const releasedAt = { at: '2026-10-20T10:00:00+05:30', by: 'Fixture actor', reason: 'Private release reason' }
  const workspace: ReviewWorkspace = {
    ...dashboardWorkspace,
    divisions: [division],
    divisionQuarantines: [
      { ...record, id: 'DQ-INVALID', initiatedAt: '2026-02-30', status: 'Released', release: { ...releasedAt, at: '2026-04-31' } },
      { ...record, id: 'DQ-HISTORICAL', initiatedAt: '2026-10-12', status: 'Released', release: releasedAt },
      { ...record, release: releasedAt },
    ],
  }
  const before = structuredClone(workspace)
  renderOverview(async () => workspace)
  const divisions = await screen.findByRole('table', { name: 'Division operational status' })
  const records = screen.getByRole('table', { name: 'Recorded division quarantines' })
  expect(within(divisions).getByText('Normal Operations')).toBeVisible()
  expect(within(records).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
    'DQ-HISTORICAL', 'DQ-TEST', 'DQ-INVALID',
  ])
  const active = within(records).getByRole('row', { name: /DQ-TEST/ })
  expect(within(active).getByText('Active', { exact: true })).toBeVisible()
  expect(within(active).getByText('07 Oct 2026 · 02:00')).toBeVisible()
  expect(within(active).getByText('Not recorded')).toBeVisible()
  const historical = within(records).getByRole('row', { name: /DQ-HISTORICAL/ })
  expect(within(historical).getByText('Released', { exact: true })).toBeVisible()
  expect(within(historical).getByText('20 Oct 2026 · 10:00')).toBeVisible()
  expect(within(within(records).getByRole('row', { name: /DQ-INVALID/ })).getAllByText('Not recorded')).toHaveLength(2)
  expect(screen.queryByText(/Private fixture reason|Private release reason|Fixture actor/)).not.toBeInTheDocument()
  expect(workspace).toEqual(before)
})

it('withholds cross-estate, mismatched, and ambiguous divisions or record IDs', async () => {
  const otherEstate = { id: 'EST-OUT', name: 'Out of scope estate' }
  const otherDivision = { ...division, id: 'DIV-OUT', name: 'Out of scope division', estateId: otherEstate.id }
  const ambiguousDivision = { ...division, id: 'DIV-AMBIGUOUS', name: 'Ambiguous division' }
  const workspace: ReviewWorkspace = {
    ...dashboardWorkspace,
    divisions: [division, otherDivision, ambiguousDivision, { ...ambiguousDivision }],
    divisionQuarantines: [
      record,
      { ...record, id: 'DQ-OUT', estate: otherEstate, division: otherDivision },
      { ...record, id: 'DQ-MISMATCH', division: otherDivision },
      { ...record, id: 'DQ-AMBIGUOUS-DIVISION', division: ambiguousDivision },
      { ...record, id: 'DQ-DUPLICATE' },
      { ...record, id: 'DQ-DUPLICATE', estate: otherEstate, division: otherDivision },
    ],
  }
  renderOverview(async () => workspace)
  expect(await screen.findByText(record.id)).toBeVisible()
  expect(screen.queryByText(/Out of scope|Ambiguous division|DQ-OUT|DQ-MISMATCH|DQ-AMBIGUOUS|DQ-DUPLICATE/)).not.toBeInTheDocument()
})

it('renders unknown current and record states and missing dates without inferring restrictions or release', async () => {
  const workspace = {
    ...dashboardWorkspace,
    divisions: [{ ...division, operationalStatus: null }],
    divisionQuarantines: [{ ...record, initiatedAt: undefined, status: 'unknown', release: { at: '2026-10-20', by: '', reason: '' } }],
  } as unknown as ReviewWorkspace
  renderOverview(async () => workspace)
  const divisions = await screen.findByRole('table', { name: 'Division operational status' })
  expect(within(divisions).getByText('Not recorded')).toBeVisible()
  const records = screen.getByRole('table', { name: 'Recorded division quarantines' })
  expect(within(records).getAllByText('Not recorded')).toHaveLength(3)
  expect(screen.queryByText(/Restricted Operations|Normal Operations|20 Oct 2026/)).not.toBeInTheDocument()
})

it('shows loading, retries workspace errors and reports an unavailable division projection', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce({ ...dashboardWorkspace, estates: [] })
  const { unavailable } = renderOverview(getWorkspace)
  expect(screen.getByLabelText('Loading division operational quarantine')).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('No division status available')).toBeVisible()
  expect(screen.getByText('No division quarantine records available')).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(unavailable).not.toHaveBeenCalled()
})

it('orders recorded instants by time and date-only values by Colombo calendar day', async () => {
  const workspace: ReviewWorkspace = {
    ...dashboardWorkspace,
    divisionQuarantines: [
      { ...record, id: 'DQ-EARLIER', initiatedAt: '2026-10-12T10:00:00+05:30' },
      { ...record, id: 'DQ-DAY', initiatedAt: '2026-10-12' },
      { ...record, id: 'DQ-TIE-A', initiatedAt: '2026-10-12T06:00:00Z' },
      { ...record, id: 'DQ-TIE-Z', initiatedAt: '2026-10-12T11:30+0530' },
      { ...record, id: 'DQ-COLOMBO-NEXT-DAY', initiatedAt: '2026-10-12T19:00:00Z' },
      { ...record, id: 'DQ-PRECISE', initiatedAt: '2026-10-12T06:00:00.0001Z' },
      { ...record, id: 'DQ-LEAP', initiatedAt: '2024-02-29' },
      { ...record, id: 'DQ-INVALID', initiatedAt: '2026-02-29T23:00:00-05:00' },
    ],
  }
  const input = {
    ...workspace,
    divisionQuarantines: [...workspace.divisionQuarantines, { ...record, id: 'DQ-MISSING', initiatedAt: undefined }],
  } as unknown as ReviewWorkspace
  const before = structuredClone(input)
  renderOverview(async () => input)
  const table = await screen.findByRole('table', { name: 'Recorded division quarantines' })
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
    'DQ-COLOMBO-NEXT-DAY', 'DQ-PRECISE', 'DQ-TIE-Z', 'DQ-TIE-A', 'DQ-EARLIER', 'DQ-DAY',
    'DQ-LEAP', 'DQ-MISSING', 'DQ-INVALID',
  ])
  expect(within(rows[2]).getByText('12 Oct 2026 · 11:30')).toBeVisible()
  expect(within(rows[4]).getByText('12 Oct 2026 · 10:00')).toBeVisible()
  expect(within(rows[5]).getByText('12 Oct 2026', { exact: true })).toBeVisible()
  expect(within(rows[6]).getByText('29 Feb 2024', { exact: true })).toBeVisible()
  for (const row of rows.slice(-2)) expect(within(row).getAllByText('Not recorded')).toHaveLength(2)
  expect(input).toEqual(before)
})

it('distinguishes the same recorded division identity in two scoped estates', async () => {
  const secondEstate = { id: 'EST-SECOND', name: estate.name }
  const overseasEstate = { id: 'EST-OUT', name: 'Out of scope estate' }
  const distinctDivision = { ...division, id: 'DIV-SECOND-ONLY', estateId: secondEstate.id }
  renderOverview(async () => ({
    ...dashboardWorkspace,
    estates: [estate, secondEstate],
    divisions: [division, { ...division, estateId: secondEstate.id }, distinctDivision],
    divisionQuarantines: [
      record,
      { ...record, id: 'DQ-SECOND', estate: secondEstate },
      { ...record, id: 'DQ-MISMATCH', division: distinctDivision },
      { ...record, id: 'DQ-OUT', estate: overseasEstate },
    ],
  }))
  const table = await screen.findByRole('table', { name: 'Recorded division quarantines' })
  expect(within(table).getByRole('columnheader', { name: 'Estate' })).toBeVisible()
  expect(within(within(table).getByRole('row', { name: /DQ-TEST/ })).getByText(`${estate.name} (${estate.id})`)).toBeVisible()
  expect(within(within(table).getByRole('row', { name: /DQ-SECOND/ })).getByText(`${secondEstate.name} (${secondEstate.id})`)).toBeVisible()
  expect(within(table).queryByText(/DQ-MISMATCH|DQ-OUT/)).not.toBeInTheDocument()
})

it('withholds malformed identities and handles missing descriptions and incomplete release metadata', async () => {
  const workspace = {
    ...dashboardWorkspace,
    divisionQuarantines: [
      null,
      { ...record, id: 'DQ-NO-ESTATE', estate: null },
      { ...record, id: 'DQ-NO-DIVISION', division: undefined },
      { ...record, id: 'DQ-BAD-PAIR', estate: { id: 123 } },
      { ...record, id: '   ' },
      { ...record, id: ' DQ-PADDED ' },
      { ...record, id: 123 },
      { ...record, estate: { id: estate.id, name: null }, division: { id: division.id, name: {} },
        status: 'Released', release: { by: 'Private actor' } },
    ],
  } as unknown as ReviewWorkspace
  renderOverview(async () => workspace)
  const table = await screen.findByRole('table', { name: 'Recorded division quarantines' })
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  const row = within(table).getByRole('row', { name: /DQ-TEST/ })
  expect(within(row).getByText(estate.id, { exact: true })).toBeVisible()
  expect(within(row).getByText(division.id, { exact: true })).toBeVisible()
  expect(within(row).getByText('Released', { exact: true })).toBeVisible()
  expect(within(row).getByText('Not recorded')).toBeVisible()
  expect(within(table).queryByText('Private actor')).not.toBeInTheDocument()
})

it('rereads the workspace on keyboard Refresh, prevents repeat requests, and recovers from a refresh failure', async () => {
  const user = userEvent.setup()
  let failRead!: (error: Error) => void
  const refreshRead = new Promise<ReviewWorkspace>((_, reject) => { failRead = reject })
  const populated = { ...dashboardWorkspace, divisionQuarantines: [record] }
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValueOnce(dashboardWorkspace)
    .mockReturnValueOnce(refreshRead).mockResolvedValueOnce(populated)
  const { client, unavailable } = renderOverview(getWorkspace)
  await screen.findByText('No division quarantine records available')
  const refresh = screen.getByRole('button', { name: 'Refresh' })
  refresh.focus()
  await user.keyboard('{Enter}')
  expect(refresh).toBeDisabled()
  expect(refresh).toHaveAttribute('aria-busy', 'true')
  await user.keyboard('{Enter}')
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  failRead(new Error('Workspace unavailable'))
  const alert = await screen.findByRole('alert')
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText(record.id)).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(3)
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
})
