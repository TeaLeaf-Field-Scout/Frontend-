import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import type { ReviewRevision } from '../domain/models'
import { correctionQueuePath, reviewPreviewPaths } from '../dev/reviewPreviewPaths'
import { CorrectionDetailPage } from '../presentation/pages/CorrectionDetailPage'
import { CorrectionComparePage } from '../presentation/pages/CorrectionComparePage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'
import { getObservationReviewFixture } from './observationDetailsFixture'

const workspaceBefore = structuredClone(dashboardWorkspace)
const unsupported = vi.fn(async () => { throw new Error('Only reads are supported') })
const clients: QueryClient[] = []

afterEach(() => {
  expect(unsupported).not.toHaveBeenCalled()
  for (const client of clients.splice(0)) {
    expect(client.getMutationCache().getAll()).toEqual([])
    client.clear()
  }
  expect(dashboardWorkspace).toEqual(workspaceBefore)
})

function renderDetail(
  id: string,
  { search = '', getWorkspace = async () => dashboardWorkspace, read = getObservationReviewFixture, compare = false }: {
    search?: string
    getWorkspace?: ReviewPort['getWorkspace']
    read?: ReviewPort['getObservationReview']
    compare?: boolean
  } = {},
) {
  const port: ReviewPort = {
    getWorkspace,
    getObservationReview: read,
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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clients.push(client)
  render(
    <MemoryRouter initialEntries={[(compare ? reviewPreviewPaths.correctionCompare(id) : reviewPreviewPaths.correction(id)) + search]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <Routes>
            <Route path={`${correctionQueuePath}/:correctionId`} element={<CorrectionDetailPage />} />
            <Route path={`${correctionQueuePath}/:correctionId/compare`} element={<CorrectionComparePage />} />
          </Routes>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

function field(label: string) {
  const value = screen.getByText(label, { selector: 'dt', exact: true }).nextElementSibling
  if (!value) throw new Error(`Missing value for ${label}`)
  return value
}

it.each([false, true])('masks crossed, outside or ambiguous corrections on direct routes (compare=%s)', async (compare) => {
  const correction = dashboardWorkspace.corrections.find(({ id }) => id === 'COR-005')!
  const otherEstate = { id: 'outside', name: 'Outside' }
  const read = vi.fn(getObservationReviewFixture)
  renderDetail(correction.id, { compare, read, getWorkspace: async () => ({
    ...dashboardWorkspace, corrections: [correction, { ...correction, observation: { ...correction.observation, estate: otherEstate } }],
  }) })
  expect(await screen.findByRole('heading', { name: 'Correction unavailable' })).toBeVisible()
  expect(read).not.toHaveBeenCalled()
})

it.each(['outside', 'crossed'])('rejects a uniquely identified correction with %s scope', async (kind) => {
  const correction = dashboardWorkspace.corrections.find(({ id }) => id === 'COR-005')!
  const otherEstate = { id: 'other estate', name: 'Other' }
  const read = vi.fn(getObservationReviewFixture)
  renderDetail(correction.id, { read, getWorkspace: async () => ({
    ...dashboardWorkspace, estates: kind === 'crossed' ? [...dashboardWorkspace.estates, otherEstate] : dashboardWorkspace.estates,
    corrections: [{ ...correction, observation: { ...correction.observation, estate: otherEstate } }],
  }) })
  expect(await screen.findByRole('heading', { name: 'Correction unavailable' })).toBeVisible()
  expect(read).not.toHaveBeenCalled()
})

it.each(['missing', 'mismatch', 'duplicate'])('retains a scoped correction but does not read a %s related observation', async (kind) => {
  const correction = dashboardWorkspace.corrections.find(({ id }) => id === 'COR-005')!
  const observation = correction.observation
  const anotherDivision = dashboardWorkspace.divisions.find(({ id }) => id !== observation.division.id)!
  const observations = kind === 'missing' ? [] : kind === 'duplicate' ? [observation, { ...observation }]
    : [{ ...observation, division: { id: anotherDivision.id, name: anotherDivision.name } }]
  const read = vi.fn(getObservationReviewFixture)
  renderDetail(correction.id, { read, getWorkspace: async () => ({ ...dashboardWorkspace, observations }) })
  expect(await screen.findByRole('heading', { name: 'Correction COR-005' })).toBeVisible()
  expect(screen.getByText('The related observation record is unavailable.')).toBeVisible()
  expect(screen.queryByRole('link', { name: observation.id })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Compare revisions' })).not.toBeInTheDocument()
  expect(read).not.toHaveBeenCalled()
})

it('retains the correction on direct comparison with an ambiguous observation and never reads it', async () => {
  const correction = dashboardWorkspace.corrections.find(({ id }) => id === 'COR-005')!
  const read = vi.fn(getObservationReviewFixture)
  renderDetail(correction.id, { compare: true, read, getWorkspace: async () => ({
    ...dashboardWorkspace, observations: [...dashboardWorkspace.observations, correction.observation],
  }) })
  expect(await screen.findByRole('heading', { name: 'Correction comparison unavailable' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Original vs Revised' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Open observation review' })).not.toBeInTheDocument()
  expect(read).not.toHaveBeenCalled()
})

it('rejects revision comparisons if a returned observation has the matching ID but a different scope pair', async () => {
  renderDetail('COR-005', { compare: true, read: async (id, signal) => {
    const review = await getObservationReviewFixture(id, signal)
    return { ...review, observation: { ...review.observation, estate: { id: 'outside', name: 'Outside' } } }
  } })
  expect(await screen.findByRole('heading', { name: 'Correction comparison unavailable' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Correction revisions' })).not.toBeInTheDocument()
})

it('renders the requested COR-041, its recorded request, and absent optional data', async () => {
  renderDetail('COR-041')
  expect(await screen.findByRole('heading', { name: 'Correction COR-041' })).toBeVisible()
  expect(screen.getByText('Requested', { selector: 'span', exact: true })).toBeVisible()
  expect(field('Requested by')).toHaveTextContent('Malini Fernando (USR-003)')
  expect(field('Estate')).toHaveTextContent('Riverbend Tea Estate (EST-002)')
  expect(field('Division')).toHaveTextContent('East Hills (DIV-005)')
  expect(field('Reason and instructions')).toHaveTextContent('Please retake a clearer image and confirm symptom details.')
  expect(screen.getByRole('heading', { name: 'Recorded correction history' })).toBeVisible()
  await screen.findByText('Correction base revision')
  expect(field('Correction base revision')).toHaveTextContent('OBSR-041-1')
  expect(field('Latest submitted revision')).toHaveTextContent('OBSR-041-1')
  expect(field('Correction candidate revision')).toHaveTextContent('Not recorded')
  expect(field('Requested evidence reference')).toHaveTextContent('Not recorded')
  expect(screen.queryByRole('link', { name: 'Compare revisions' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Recorded rejection' })).not.toBeInTheDocument()
})

it('shows the recorded COR-005 base and candidate without marking either effective', async () => {
  renderDetail('COR-005', { search: '?status=resubmitted' })
  expect(await screen.findByRole('heading', { name: 'Correction COR-005' })).toBeVisible()
  expect(await screen.findByText('Updated synthetic symptom description')).toBeVisible()
  expect(field('Correction base revision')).toHaveTextContent('OBSR-005-1')
  expect(field('Correction candidate revision')).toHaveTextContent('OBSR-005-2')
  expect(field('Latest submitted revision')).toHaveTextContent('OBSR-005-2')
  expect(field('Review effective revision')).toHaveTextContent('Not available in the preview')
  expect(screen.getByRole('link', { name: 'OBS-005' })).toHaveAttribute('href', '/dev/reviews/observations/OBS-005')
  expect(screen.getByRole('link', { name: 'Back to correction queue' })).toHaveAttribute('href', `${correctionQueuePath}?status=resubmitted`)
  expect(screen.getByRole('link', { name: 'Compare revisions' })).toHaveAttribute('href', `${correctionQueuePath}/COR-005/compare?status=resubmitted`)
  expect(screen.getAllByRole('link')).toHaveLength(3)
  expect(screen.queryByRole('button', { name: /compare|approve|reject|apply|resubmit|export/i })).not.toBeInTheDocument()
})

it('withholds missing base and mismatched candidate references without substituting latest', async () => {
  renderDetail('COR-005', { read: async (id, signal) => {
    const review = await getObservationReviewFixture(id, signal)
    return { ...review, revisions: review.revisions.slice(1).map((revision) => ({ ...revision, correctionId: 'OTHER' })) }
  } })
  await screen.findByText('Correction candidate revision')
  expect(field('Correction base revision')).toHaveTextContent('Unavailable or inconsistent reference')
  expect(field('Correction candidate revision')).toHaveTextContent('Unavailable or inconsistent reference')
  expect(field('Latest submitted revision')).toHaveTextContent('OBSR-005-2')
  expect(screen.queryByText('Updated synthetic symptom description')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Compare revisions' })).not.toBeInTheDocument()
})

const differences = 'Field differences between OBSR-005-1 and OBSR-005-2'

it('fixes COR-005 to its base and candidate even when another revision is latest', async () => {
  renderDetail('COR-005', { compare: true, search: '?status=resubmitted', read: async (id, signal) => {
    const review = await getObservationReviewFixture(id, signal)
    const candidate = review.revisions[1]
    const latest = { ...candidate, id: 'OBSR-005-3', number: 3, submittedAt: '2026-10-21T09:00:00+05:30', correctionId: null }
    return { ...review, observation: { ...review.observation, revisionNumber: 3 }, revisions: [latest, ...review.revisions] }
  } })
  const table = await screen.findByRole('table', { name: differences })
  expect(within(table).getByText('Updated synthetic symptom description')).toBeVisible()
  expect(field('Latest submitted revision')).toHaveTextContent('OBSR-005-3')
  expect(field('Review effective revision')).toHaveTextContent('Not available in the preview')
  expect(screen.getByRole('region', { name: 'Previous revision: OBSR-005-1' })).toBeVisible()
  expect(screen.getByRole('region', { name: 'Compared revision: OBSR-005-2' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Back to correction' })).toHaveAttribute('href', `${correctionQueuePath}/COR-005?status=resubmitted`)
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /approve|reject|apply|resubmit|export|inspect/i })).not.toBeInTheDocument()
  expect(screen.getAllByRole('link')).toHaveLength(2)
})

it('shows no comparison for requested COR-041 and does not load its observation', async () => {
  const read = vi.fn(getObservationReviewFixture)
  renderDetail('COR-041', { compare: true, read })
  expect(await screen.findByText('No revision to compare')).toBeVisible()
  expect(read).not.toHaveBeenCalled()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

const invalidSnapshots: Array<[string, (base: ReviewRevision, candidate: ReviewRevision) => ReviewRevision[]]> = [
  ['missing base', (_base, candidate) => [candidate]],
  ['missing candidate', (base) => [base]],
  ['duplicate revision ID', (base, candidate) => [base, { ...candidate, id: base.id }]],
  ['ambiguous base number', (base, candidate) => [base, candidate, { ...base, id: 'OTHER-BASE' }]],
  ['ambiguous candidate number', (base, candidate) => [base, candidate, { ...candidate, id: 'OTHER-CANDIDATE' }]],
  ['foreign observation', (base, candidate) => [base, { ...candidate, observationId: 'OBS-041' }]],
  ['incorrect correction linkage', (base, candidate) => [base, { ...candidate, correctionId: 'COR-041' }]],
  ['incorrect candidate number', (base, candidate) => [base, { ...candidate, number: 3 }]],
  ['inconsistent candidate timestamp', (base, candidate) => [base, { ...candidate, submittedAt: base.submittedAt }]],
  ['contradictory submission order', (base, candidate) => [{ ...base, submittedAt: '2026-10-21T09:00:00+05:30' }, candidate]],
]

it.each(invalidSnapshots)('withholds the comparison for %s', async (_label, change) => {
  renderDetail('COR-005', { compare: true, read: async (id, signal) => {
    const review = await getObservationReviewFixture(id, signal)
    return { ...review, revisions: change(review.revisions[0], review.revisions[1]) }
  } })
  expect(await screen.findByText('Correction comparison unavailable')).toBeVisible()
  expect(screen.queryByRole('table', { name: differences })).not.toBeInTheDocument()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
})

it('does not substitute base evidence for an absent candidate photo', async () => {
  renderDetail('COR-005', { compare: true, read: async (id, signal) => {
    const review = await getObservationReviewFixture(id, signal)
    return { ...review, revisions: [review.revisions[0], { ...review.revisions[1], photo: null }] }
  } })
  const candidate = await screen.findByRole('region', { name: 'Compared revision: OBSR-005-2' })
  expect(within(candidate).getByText('No evidence available.')).toBeVisible()
  expect(within(candidate).queryByRole('button', { name: /enlarge/i })).not.toBeInTheDocument()
  const base = screen.getByRole('region', { name: 'Previous revision: OBSR-005-1' })
  expect(within(base).getByRole('button', { name: /enlarge/i })).toBeVisible()
})

it('handles an unknown correction on the comparison route', async () => {
  renderDetail('COR-UNKNOWN', { compare: true, search: '?status=requested' })
  expect(await screen.findByText('Correction unavailable')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Back to correction queue' })).toHaveAttribute('href', `${correctionQueuePath}?status=requested`)
})

it('shows comparison loading while the workspace is pending', () => {
  renderDetail('COR-005', { compare: true, getWorkspace: () => new Promise(() => {}) })
  expect(screen.getByLabelText('Loading correction comparison')).toHaveAttribute('aria-busy', 'true')
})

it('retries both failed comparison reads before rendering the pair', async () => {
  const user = userEvent.setup()
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(dashboardWorkspace)
  const read = vi.fn(getObservationReviewFixture).mockRejectedValueOnce(new Error('Observation unavailable'))
  renderDetail('COR-005', { compare: true, getWorkspace, read })
  await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Original vs Revised' })).toBeVisible()
  await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('table', { name: differences })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(read).toHaveBeenCalledTimes(2)
})

it('shows an unavailable correction and drops invalid queue filters without requesting an observation', async () => {
  const read = vi.fn(getObservationReviewFixture)
  renderDetail('COR-UNKNOWN', { search: '?status=verified', read })
  expect(await screen.findByText('Correction unavailable')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Back to correction queue' })).toHaveAttribute('href', correctionQueuePath)
  expect(read).not.toHaveBeenCalled()
})

it('shows loading while the scoped workspace read is pending', () => {
  renderDetail('COR-005', { getWorkspace: () => new Promise(() => {}) })
  expect(screen.getByLabelText('Loading correction details')).toHaveAttribute('aria-busy', 'true')
})

it('retries both a workspace read and a related observation read', async () => {
  const user = userEvent.setup()
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(dashboardWorkspace)
  const read = vi.fn(getObservationReviewFixture).mockRejectedValueOnce(new Error('Observation unavailable'))
  renderDetail('COR-005', { getWorkspace, read })
  await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Correction COR-005' })).toBeVisible()
  await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Updated synthetic symptom description')).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
  expect(read).toHaveBeenCalledTimes(2)
})
