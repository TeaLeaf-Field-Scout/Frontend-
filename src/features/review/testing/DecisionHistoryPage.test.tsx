import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { matchRoutes, MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router'
import { expect, it, vi } from 'vitest'
import { reviewPreviewRoutes } from '@/app/routing/reviewPreview'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { observationNavigationState } from '../dev/observationQueueNavigation'
import { historyPath, observationPath } from '../dev/reviewPreviewPaths'
import type { ReviewWorkspace } from '../domain/models'
import { DecisionHistoryPage } from '../presentation/pages/DecisionHistoryPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'
import { AssignmentHistory } from '../assignment/presentation/AssignmentHistory'
import { assignmentReadFixture } from '../assignment/testing/assignmentReadFixture'

const observation = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-005')!
const decision = dashboardWorkspace.decisions.find(({ targetId }) => targetId === observation.id)!
const projection: ReviewWorkspace = { ...dashboardWorkspace, observations: [observation], decisions: [decision] }

function ObservationDestination() {
  const { observationId } = useParams()
  const { state } = useLocation()
  const origin = observationNavigationState(state)
  return <h1 data-origin={typeof origin === 'string' ? origin : undefined}>Observation {observationId}</h1>
}

function renderHistory(getWorkspace: ReviewPort['getWorkspace'] = async () => dashboardWorkspace, additionalSection?: ReactNode) {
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
    <MemoryRouter initialEntries={[historyPath]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <Routes>
            <Route path={historyPath} element={<DecisionHistoryPage additionalSection={additionalSection} />} />
            <Route path={`${observationPath}/:observationId`} element={<ObservationDestination />} />
          </Routes>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { client, unavailable }
}

it('shows the ten recorded decisions in legacy order and limits the summary to its four display fields', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>().mockResolvedValue(dashboardWorkspace)
  const { client, unavailable } = renderHistory(getWorkspace)
  const table = await screen.findByRole('table', { name: 'Observation History' })
  expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
    'Observation', 'Division / estate', 'Recorded event', 'Date',
  ])
  expect(within(table).getAllByRole('link').map((link) => link.textContent)).toEqual([
    'OBS-015', 'OBS-032', 'OBS-006', 'OBS-005', 'OBS-024',
    'OBS-004', 'OBS-023', 'OBS-042', 'OBS-041', 'OBS-040',
  ])
  const row = within(table).getByRole('row', { name: /OBS-005/ })
  expect(observation.reviewStatus).toBe('resubmitted')
  expect(within(row).getByText('Correction requested')).toBeVisible()
  expect(within(row).getByText('06 Oct 2026')).toBeVisible()
  expect(within(table).getByText('07 Oct 2026 · 13:00')).toBeVisible()
  expect(within(table).queryByText(/Resubmitted|Malini Fernando|Retake clearer image|OBSR-|CASE-|QUA-/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(getWorkspace).toHaveBeenCalledTimes(1)
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
})

it('does not derive decisions from current statuses when the projection is empty', async () => {
  renderHistory(async () => ({ ...dashboardWorkspace, decisions: [] }))
  expect(await screen.findByText('No observation history available')).toBeVisible()
  expect(screen.queryByRole('link', { name: 'OBS-005' })).not.toBeInTheDocument()
})

it.each([
  ['ordinary date', '2026-02-28', '28 Feb 2026'],
  ['leap day', '2028-02-29', '29 Feb 2028'],
  ['timestamp with offset', '2026-10-07T13:00:00+05:30', '07 Oct 2026 · 13:00'],
  ['UTC timestamp with milliseconds', '2026-10-06T20:30:00.123Z', '07 Oct 2026 · 02:00'],
  ['February 30', '2026-02-30', 'Not recorded'],
  ['April 31', '2026-04-31', 'Not recorded'],
  ['non-leap-year February 29', '2026-02-29', 'Not recorded'],
  ['non-leap century February 29', '2100-02-29', 'Not recorded'],
  ['impossible timestamp date', '2026-02-30T12:00:00+05:30', 'Not recorded'],
  ['month 13', '2026-13-01', 'Not recorded'],
  ['month zero', '2026-00-01', 'Not recorded'],
  ['day zero', '2026-01-00', 'Not recorded'],
  ['day 32', '2026-01-32', 'Not recorded'],
  ['missing offset', '2026-02-28T12:00:00', 'Not recorded'],
  ['invalid hour', '2026-02-28T24:00:00Z', 'Not recorded'],
  ['malformed date', '02/28/2026', 'Not recorded'],
  ['empty string', '', 'Not recorded'],
  ['whitespace only', '   ', 'Not recorded'],
  ['null', null, 'Not recorded'],
  ['undefined', undefined, 'Not recorded'],
  ['number', 20260228, 'Not recorded'],
  ['object', { date: '2026-02-28' }, 'Not recorded'],
] as const)('renders the recorded date for %s', async (_name, decidedAt, display) => {
  const record = { ...decision, decidedAt } as unknown as typeof decision
  renderHistory(async () => ({ ...projection, decisions: [record] }))
  expect(await screen.findByRole('cell', { name: display })).toBeVisible()
  expect(screen.getByText('Correction requested')).toBeVisible()
})

it('orders mixed dated and undated decisions without mutating recorded values', async () => {
  const entries = [
    ['DEC-021', 'OBS-201', '2026-01-31'],
    ['DEC-026', 'OBS-206', '2026-04-31'],
    ['DEC-027', 'OBS-207', null],
    ['DEC-025', 'OBS-205', '2026-02-28'],
    ['DEC-022', 'OBS-202', '2026-02-28T18:00:00+05:30'],
    ['DEC-024', 'OBS-204', '2026-02-30'],
    ['DEC-023', 'OBS-203', ''],
  ] as const
  const workspace = {
    ...projection,
    observations: entries.map(([, id]) => ({ ...observation, id })),
    decisions: entries.map(([id, targetId, decidedAt]) => ({ ...decision, id, targetId, decidedAt })),
  } as unknown as ReviewWorkspace
  const before = structuredClone(workspace)
  renderHistory(async () => workspace)
  const table = await screen.findByRole('table', { name: 'Observation History' })
  expect(within(table).getAllByRole('link').map((link) => link.textContent)).toEqual([
    'OBS-205', 'OBS-202', 'OBS-201', 'OBS-207', 'OBS-206', 'OBS-204', 'OBS-203',
  ])
  expect(within(table).getAllByRole('cell', { name: 'Not recorded' })).toHaveLength(4)
  expect(workspace).toEqual(before)
})

it('shows loading, an error and retry on the workspace read', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable')).mockResolvedValueOnce(projection)
  const { unavailable } = renderHistory(getWorkspace)
  expect(screen.getByLabelText('Loading decision history')).toHaveAttribute('aria-busy', 'true')
  const error = await screen.findByRole('alert')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  await userEvent.click(within(error).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('link', { name: observation.id })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(unavailable).not.toHaveBeenCalled()
})

const otherEstate = { id: 'EST-OTHER', name: 'Other Estate' }
const otherDivision = { id: 'DIV-OTHER', name: 'Other Division' }
const outsideDivision = { ...observation, division: otherDivision }
const mismatchedObservation = { ...observation, estate: otherEstate }
const otherScopeObservation = { ...outsideDivision, id: 'OBS-OUTSIDE', estate: otherEstate }
const missingTarget: Partial<typeof decision> = { ...decision }
delete missingTarget.targetId

it.each<[string, ReviewWorkspace]>([
  ['unknown target', { ...projection, decisions: [{ ...decision, targetId: 'OBS-UNKNOWN' }] }],
  ['missing target', { ...projection, decisions: [missingTarget] } as unknown as ReviewWorkspace],
  ['null target', { ...projection, decisions: [{ ...decision, targetId: null }] } as unknown as ReviewWorkspace],
  ['blank target', { ...projection, decisions: [{ ...decision, targetId: '   ' }] }],
  ['non-string target', { ...projection, decisions: [{ ...decision, targetId: 42 }] } as unknown as ReviewWorkspace],
  ['malformed decision ID', { ...projection, decisions: [{ ...decision, id: null }] } as unknown as ReviewWorkspace],
  ['duplicate decision ID', { ...projection, decisions: [decision, { ...decision }] }],
  ['duplicate decision ID across scopes', {
    ...projection,
    observations: [observation, otherScopeObservation],
    decisions: [decision, { ...decision, targetId: otherScopeObservation.id, divisionId: otherDivision.id }],
  }],
  ['duplicate target ID', { ...projection, observations: [observation, mismatchedObservation] }],
  ['out-of-scope estate', { ...projection, estates: [], observations: [observation] }],
  ['out-of-scope division', { ...projection, observations: [outsideDivision], decisions: [{ ...decision, divisionId: otherDivision.id }] }],
  ['mismatched estate/division pair', { ...projection, estates: [...projection.estates, otherEstate], observations: [mismatchedObservation] }],
  ['mismatched recorded division', { ...projection, decisions: [{ ...decision, divisionId: 'DIV-004' }] }],
  ['missing recorded division', { ...projection, decisions: [{ ...decision, divisionId: null }] }],
  ['quarantine decision', { ...projection, decisions: [{ ...decision, type: 'quarantine', outcome: 'released' }] }],
  ['expert outcome', { ...projection, decisions: [{ ...decision, type: 'referral', outcome: 'expert_decision' }] }],
])('withholds records without a permitted observation match for %s', async (_name, workspace) => {
  renderHistory(async () => workspace)
  expect(await screen.findByText('No observation history available')).toBeVisible()
  expect(screen.queryByRole('link', { name: /^OBS/ })).not.toBeInTheDocument()
  expect(screen.queryByText(/Other Estate|Other Division|Correction requested|Released/)).not.toBeInTheDocument()
})

it.each([
  ['OBS/005', 'OBS%2F005'],
  ['OBS%005', 'OBS%25005'],
])('opens the exact recorded observation %s through the existing route', async (id, segment) => {
  renderHistory(async () => ({
    ...projection, observations: [{ ...observation, id }], decisions: [{ ...decision, targetId: id }],
  }))
  const link = await screen.findByRole('link', { name: id })
  const destination = `${observationPath}/${segment}`
  expect(link).toHaveAttribute('href', destination)
  expect(matchRoutes(reviewPreviewRoutes, destination)?.at(-1)?.params.observationId).toBe(id)
  await userEvent.click(link)
  expect(await screen.findByRole('heading', { name: `Observation ${id}` })).toBeVisible()
})

it('shows an unavailable link when the exact scoped observation ID would change in routing', async () => {
  const id = 'OBS%2F005'
  renderHistory(async () => ({
    ...projection, observations: [{ ...observation, id }], decisions: [{ ...decision, targetId: id }],
  }))
  expect(await screen.findByText(`${id} · unavailable`)).toBeVisible()
  expect(screen.queryByRole('link', { name: id })).not.toBeInTheDocument()
})

it.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])('preserves archive=%s and distinct decisions=%s in one history table', async (hasArchive, hasDecisions) => {
  const archived = { ...observation, archivedAt: hasArchive ? '2026-10-20' : null }
  const active = { ...observation, id: 'OBS-ACTIVE', processEndedAt: '2026-10-21', archivedAt: '' }
  const workspace: ReviewWorkspace = {
    ...projection,
    observations: [archived, active],
    decisions: hasDecisions ? [
      { ...decision, revision: { id: 'OBSR-005-1', number: 1 } },
      { ...decision, id: 'SECOND-DECISION', type: 'verification', outcome: 'verified', revision: { id: 'OBSR-005-2', number: 2 } },
    ] : [],
  }
  const before = structuredClone(workspace)
  const { unavailable, client } = renderHistory(async () => workspace, <AssignmentHistory fixture={assignmentReadFixture} embedded />)

  const history = within(await screen.findByRole('table', { name: 'Observation History' }))
  expect(screen.getAllByRole('table')).toHaveLength(2)
  expect(screen.queryByRole('table', { name: 'Archived observations' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Archived Observations' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View Assignment History' })).not.toBeInTheDocument()
  expect(history.queryAllByRole('link', { name: observation.id })).toHaveLength(Number(hasArchive) + (hasDecisions ? 2 : 0))
  expect(history.queryAllByText('Archived observation', { exact: true })).toHaveLength(Number(hasArchive))
  expect(history.queryAllByText('Correction requested')).toHaveLength(Number(hasDecisions))
  expect(history.queryAllByText('Verified', { exact: true })).toHaveLength(Number(hasDecisions))
  expect(history.queryByText(active.id)).not.toBeInTheDocument()
  expect(history.queryByText(/OBSR-/)).not.toBeInTheDocument()
  expect(Boolean(screen.queryByText('No archived observations available'))).toBe(!hasArchive && hasDecisions)
  expect(Boolean(screen.queryByText('No decision history available'))).toBe(hasArchive && !hasDecisions)
  expect(Boolean(history.queryByText('No observation history available'))).toBe(!hasArchive && !hasDecisions)
  expect(workspace).toEqual(before)
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
})

it('matches exact workspace pairs and withholds links for missing, ambiguous and unroutable IDs', async () => {
  const archived = { ...observation, archivedAt: '2026-10-20' }
  const withoutId: Partial<typeof archived> = { ...archived }
  delete withoutId.id
  const workspace = {
    ...projection,
    estates: [...projection.estates, otherEstate],
    divisions: [...projection.divisions, { ...otherDivision, estateId: otherEstate.id }],
    decisions: [],
    observations: [
      { ...archived, id: 'OBS-VALID' },
      { ...archived, id: 'OBS-WRONG-PAIR', estate: otherEstate },
      { ...archived, id: 'OBS-UNKNOWN-DIVISION', division: { ...otherDivision, id: 'DIV-UNKNOWN' } },
      { ...archived, id: 'OBS-UNKNOWN-ESTATE', estate: { ...otherEstate, id: 'EST-UNKNOWN' } },
      { ...archived, id: 'OBS-DUPLICATE' },
      { ...archived, id: 'OBS-DUPLICATE', archivedAt: null, estate: otherEstate },
      { ...archived, id: 'OBS%2F005' },
      { ...archived, id: ' OBS-SPACED ' },
      withoutId,
    ],
  } as ReviewWorkspace
  renderHistory(async () => workspace)

  const archive = within(await screen.findByRole('table', { name: 'Observation History' }))
  expect(archive.getAllByRole('link').map((link) => link.textContent)).toEqual(['OBS-VALID'])
  expect(archive.getByText('OBS%2F005 · unavailable')).toBeVisible()
  expect(archive.getByText(/OBS-SPACED.*unavailable/)).toBeVisible()
  expect(archive.getByText('Observation ID unavailable')).toBeVisible()
  expect(archive.queryByText(/WRONG-PAIR|UNKNOWN-|DUPLICATE/)).not.toBeInTheDocument()
})

it('sorts recorded archive dates and presents invalid markers neutrally without changing membership or source data', async () => {
  const observations = [
    { ...observation, id: 'OBS-C', archivedAt: '2026-10-20' },
    { ...observation, id: 'OBS-Y', archivedAt: ' ' },
    { ...observation, id: 'OBS-B', archivedAt: '2026-10-20T10:00:00+05:30' },
    { ...observation, id: 'OBS-D', archivedAt: '2026-10-20' },
    { ...observation, id: 'OBS-X', archivedAt: '2026-02-30' },
    { ...observation, id: 'OBS-A', archivedAt: '2026-10-20T04:30:00Z' },
    { ...observation, id: 'OBS-NO-MARKER', archivedAt: undefined },
  ]
  const before = structuredClone(observations)
  renderHistory(async () => ({ ...projection, decisions: [], observations: observations as ReviewWorkspace['observations'] }))

  const table = await screen.findByRole('table', { name: 'Observation History' })
  expect(within(table).getAllByRole('link').map((link) => link.textContent)).toEqual([
    'OBS-A', 'OBS-B', 'OBS-C', 'OBS-D', 'OBS-X', 'OBS-Y',
  ])
  expect(within(table).getAllByText('20 Oct 2026 · 10:00')).toHaveLength(2)
  expect(within(table).getAllByText('20 Oct 2026')).toHaveLength(2)
  expect(within(table).getAllByText('Not recorded')).toHaveLength(2)
  expect(screen.getByText('No decision history available')).toBeVisible()
  expect(observations).toEqual(before)
})

it('passes the existing validated History origin on an ordinary recorded decision link', async () => {
  renderHistory(async () => projection)
  await userEvent.click(await screen.findByRole('link', { name: 'OBS-005' }))
  expect(await screen.findByRole('heading', { name: 'Observation OBS-005' })).toHaveAttribute('data-origin', 'observation-history')
})

it('keeps Assignment History available during an Observation History error and retry', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable')).mockResolvedValueOnce(projection)
  const { unavailable } = renderHistory(getWorkspace, <AssignmentHistory fixture={assignmentReadFixture} embedded />)

  const assignments = screen.getByRole('table', { name: 'Completed assignments' })
  expect(assignments).toBeVisible()
  expect(screen.getByLabelText('Loading decision history')).toBeVisible()
  const error = await screen.findByRole('alert')
  expect(within(assignments).getAllByRole('row')).toHaveLength(5)
  expect(screen.queryByRole('table', { name: 'Observation History' })).not.toBeInTheDocument()
  await userEvent.click(within(error).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('table', { name: 'Observation History' })).toBeVisible()
  expect(assignments).toBeVisible()
  expect(within(assignments).getAllByRole('row')).toHaveLength(5)
  expect(unavailable).not.toHaveBeenCalled()
})

it('keeps recorded observation decisions visible when Assignment History has no scoped rows', async () => {
  renderHistory(async () => projection, <AssignmentHistory fixture={{ ...assignmentReadFixture, scope: [] }} embedded />)
  expect(screen.getByRole('heading', { level: 2, name: 'Observation History' })).toBeVisible()
  expect(screen.getByRole('heading', { level: 2, name: 'Assignment History' })).toBeVisible()
  expect(await screen.findByRole('table', { name: 'Observation History' })).toBeVisible()
  expect(screen.getAllByRole('table')).toHaveLength(2)
  expect(within(screen.getByRole('table', { name: 'Completed assignments' })).getByText('No completed assignments')).toBeVisible()
})
