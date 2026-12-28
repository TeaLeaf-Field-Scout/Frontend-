import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { matchRoutes, MemoryRouter, Route, Routes, useParams } from 'react-router'
import { expect, it, vi } from 'vitest'
import { reviewPreviewRoutes } from '@/app/routing/reviewPreview'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { observationPath, referralsPath, reviewPreviewPaths } from '../dev/reviewPreviewPaths'
import type { Referral, ReviewObservation, ReviewWorkspace } from '../domain/models'
import { ObservationReadBoundary } from '../presentation/components/ObservationReadBoundary'
import { ExpertDiagnosisPage } from '../presentation/pages/ExpertDiagnosisPage'
import { ReferralsPage } from '../presentation/pages/ReferralsPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace as workspace } from './dashboardWorkspace'
import { getObservationReviewFixture } from './observationDetailsFixture'

function ObservationDestination() {
  const { observationId } = useParams()
  return (
    <ObservationReadBoundary observationId={observationId}>
      {(review) => <h1>Observation {review.observation.id}</h1>}
    </ObservationReadBoundary>
  )
}

function renderReferrals(
  search = '',
  getWorkspace: ReviewPort['getWorkspace'] = async () => workspace,
  path = referralsPath,
  getObservationReview?: ReviewPort['getObservationReview'],
) {
  const unavailable = vi.fn(async () => { throw new Error('Expected a workspace read only') })
  const port: ReviewPort = {
    getWorkspace,
    getObservationReview: getObservationReview ?? unavailable,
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
    <MemoryRouter initialEntries={[path + search]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <Routes>
            <Route path={referralsPath} element={<ReferralsPage />} />
            <Route path={`${referralsPath}/:referralId/diagnosis`} element={<ExpertDiagnosisPage />} />
            <Route path={`${observationPath}/:observationId`} element={<ObservationDestination />} />
          </Routes>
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

it('opens the selected referral and displays its recorded diagnosis independently of a pending case link', async () => {
  const source = workspace.referrals[0]
  const referral: Referral = {
    ...source,
    linkStatus: 'pending_case_link',
    caseId: 'CASE-UNCONFIRMED',
    diagnosis: { ...source.diagnosis!, disease: { id: 'DIS-003', name: 'Brown blight' } },
  }
  const projected = { ...workspace, referrals: [referral] }
  const baseline = structuredClone(projected)
  const { unavailable, client } = renderReferrals('?sent=REF-006', async () => projected)
  const link = await screen.findByRole('link', { name: 'View diagnosis details' })
  expect(link).toHaveAttribute('href', `${referralsPath}/REF-006/diagnosis?sent=REF-006`)
  const user = userEvent.setup()
  await user.click(link)
  expect(await screen.findByRole('heading', { name: 'Expert Diagnosis · REF-006' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'OBS-006' })).toHaveAttribute('href', '/dev/reviews/observations/OBS-006')
  for (const [label, value] of [
    ['Referral ID', 'REF-006'], ['Estate', 'Riverbend Tea Estate'], ['Division', 'West Terrace'],
    ['Expert', 'Dr Tara Wijesinghe'], ['Referred', '07 Oct 2026 · 13:00'], ['Link status', 'Pending case link'],
    ['Case ID', 'Not recorded'], ['Suspected disease', 'Grey blight'], ['Confirmed diagnosis', 'Brown blight'],
    ['Diagnosed', '07 Oct 2026 · 15:00'], ['Expert statement', source.diagnosis!.statement],
  ]) {
    expect(screen.getByText(label, { exact: true }).nextElementSibling).toHaveTextContent(value)
  }
  expect(screen.queryByText('CASE-UNCONFIRMED')).not.toBeInTheDocument()
  expect(screen.queryByText('Case created')).not.toBeInTheDocument()
  expect(screen.queryByText('Case status')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(unavailable).not.toHaveBeenCalled()
  expect(client.getMutationCache().getAll()).toEqual([])
  expect(projected).toEqual(baseline)
  await user.click(screen.getByRole('link', { name: 'Back to Expert Referrals' }))
  expect(await screen.findByRole('heading', { name: 'REF-006 progress' })).toBeVisible()
})

it('shows a confirmed case and unrecorded diagnosis without treating a referral as a diagnosis', async () => {
  renderReferrals('', undefined, reviewPreviewPaths.expertDiagnosis('REF-023'))
  expect(await screen.findByRole('heading', { name: 'Expert Diagnosis · REF-023' })).toBeVisible()
  expect(screen.getByText('Link status').nextElementSibling).toHaveTextContent('Linked')
  expect(screen.getByText('Case ID').nextElementSibling).toHaveTextContent('CASE-023')
  expect(screen.getByText('Case status').nextElementSibling).toHaveTextContent('Awaiting diagnosis')
  expect(screen.getByText('Suspected disease').nextElementSibling).toHaveTextContent('Brown blight')
  for (const field of ['Confirmed diagnosis', 'Diagnosed', 'Expert statement']) {
    expect(screen.getByText(field).nextElementSibling).toHaveTextContent('Not recorded')
  }
})

it('keeps missing, malformed, and ambiguous referral IDs unselectable while the valid referral can open Details', async () => {
  const source = workspace.referrals[0]
  const omitted: Partial<Referral> = { ...source }
  delete omitted.id
  const malformed = [omitted, ...[undefined, null, '', '   ', {}, 12, false, ' REF-006 ', '..', '\uD800']
    .map((id) => ({ ...source, id }))] as unknown as Referral[]
  const duplicate = { ...source, id: 'REF-DUPLICATE' }
  renderReferrals('?sent=REF-DUPLICATE', async () => ({
    ...workspace, referrals: [...malformed, duplicate, { ...duplicate }, source],
  }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getAllByRole('cell', { name: 'Not recorded' })).toHaveLength(8)
  expect(within(table).getAllByRole('cell', { name: 'REF-DUPLICATE' })).toHaveLength(2)
  expect(within(table).getAllByRole('button')).toEqual([within(table).getByRole('button', { name: 'REF-006' })])
  for (const row of within(table).getAllByRole('row')) {
    expect(row).not.toHaveAttribute('tabindex')
    expect(row).not.toHaveAttribute('aria-label')
  }
  expect(screen.queryByRole('heading', { name: 'REF-DUPLICATE progress' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  expect(await screen.findByRole('heading', { name: 'Expert Diagnosis · REF-006' })).toBeVisible()
})

const source = workspace.referrals[0]
const otherEstate = { id: 'EST-OTHER', name: 'Other estate' }
const mismatched = { ...source, observation: { ...source.observation, estate: otherEstate } }

it.each<[string, string, ReviewWorkspace]>([
  ['unknown ID', 'REF-UNKNOWN', workspace],
  ['padded ID', ` ${source.id} `, { ...workspace, referrals: [source, { ...source, id: ` ${source.id} ` }] }],
  ['blank ID', '   ', workspace],
  ['encoded slash', 'REF/006', { ...workspace, referrals: [{ ...source, id: 'REF/006' }] }],
  ['duplicate ID', source.id, { ...workspace, referrals: [source, { ...source }] }],
  ['out-of-scope division', source.id, { ...workspace, divisions: [] }],
  ['mismatched estate/division pair', source.id, { ...workspace, estates: [...workspace.estates, otherEstate], referrals: [mismatched] }],
])('shows Details as unavailable for a direct %s', async (_label, id, projected) => {
  renderReferrals('', async () => projected, reviewPreviewPaths.expertDiagnosis(id))
  expect(await screen.findByText('Expert diagnosis details unavailable')).toBeVisible()
  expect(screen.queryByText('Dr Tara Wijesinghe')).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Recorded diagnosis' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to Expert Referrals' })).toHaveAttribute('href', referralsPath)
})

it('resolves a unique in-scope referral even if an out-of-scope pair shares its ID', async () => {
  renderReferrals('', async () => ({
    ...workspace, estates: [...workspace.estates, otherEstate], referrals: [mismatched, source],
  }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getAllByRole('button', { name: source.id })).toHaveLength(1)
  await userEvent.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  expect(await screen.findByText('Riverbend Tea Estate')).toBeVisible()
  expect(screen.queryByText(otherEstate.name)).not.toBeInTheDocument()
})

it.each([
  ['duplicates', [source.observation, { ...source.observation }]],
  ['a mismatched pair', [mismatched.observation]],
] as const)('withholds observation navigation for %s on the list and Details', async (_label, observations) => {
  renderReferrals('', async () => ({ ...workspace, referrals: [source], observations: [...observations] }))
  expect(await screen.findByText('OBS-006 · unavailable')).toBeVisible()
  expect(screen.queryByRole('link', { name: 'OBS-006' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  expect(await screen.findByText('OBS-006 · unavailable')).toBeVisible()
  expect(screen.queryByRole('link', { name: 'OBS-006' })).not.toBeInTheDocument()
})

it.each([
  ['OBS-006', 'OBS-006'],
  ['OBS/006', 'OBS%2F006'],
  ['OBS%006', 'OBS%25006'],
  [' OBS/006 %?# ', '%20OBS%2F006%20%25%3F%23%20'],
])('opens the exact observation %s through the list and Details link', async (id, segment) => {
  const observation = { ...source.observation, id }
  const detail = await getObservationReviewFixture(source.observation.id)
  const getObservationReview = vi.fn<ReviewPort['getObservationReview']>()
    .mockResolvedValue({ ...detail, observation })
  renderReferrals('', async () => ({
    ...workspace, referrals: [{ ...source, observation }], observations: [observation],
  }), referralsPath, getObservationReview)

  const user = userEvent.setup()
  const listLink = await screen.findByRole('link', { name: id.trim() })
  const destination = `${observationPath}/${segment}`
  expect(listLink).toHaveAttribute('href', destination)
  expect(listLink.textContent).toBe(id)
  expect(matchRoutes(reviewPreviewRoutes, destination)?.at(-1)?.params.observationId).toBe(id)
  await user.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  const detailsLink = await screen.findByRole('link', { name: id.trim() })
  expect(detailsLink).toHaveAttribute('href', destination)
  expect(detailsLink.textContent).toBe(id)
  await user.click(detailsLink)
  expect(await screen.findByRole('heading', { name: `Observation ${id.trim()}` })).toBeVisible()
  expect(getObservationReview).toHaveBeenCalledTimes(1)
  expect(getObservationReview.mock.calls[0][0]).toBe(id)
})

it.each([
  ['omitted', true, undefined],
  ['undefined', false, undefined],
  ['null', false, null],
  ['empty', false, ''],
  ['blank', false, '   '],
  ['non-string', false, 42],
] as const)('renders a %s observation reference as Not recorded on the list and Details', async (_label, omitId, id) => {
  const reference: Partial<ReviewObservation> = { ...source.observation }
  if (omitId) delete reference.id
  const observation = (omitId ? reference : { ...reference, id }) as unknown as ReviewObservation
  renderReferrals('', async () => ({ ...workspace, referrals: [{ ...source, observation }], observations: [observation] }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getByRole('cell', { name: 'Not recorded' })).toBeVisible()
  expect(within(table).queryByRole('link')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  const label = await screen.findByText('Observation', { selector: 'dt' })
  expect(label.nextElementSibling).toHaveTextContent('Not recorded')
  expect(label.nextElementSibling?.querySelector('a')).toBeNull()
})

const encodedObservation = { ...source.observation, id: 'OBS/006' }
const otherDivision = { id: 'DIV-OUTSIDE', name: 'Out-of-scope observation division' }

it.each<[string, string, ReviewObservation[]]>([
  ['unknown ID', encodedObservation.id, []],
  ['duplicate encoded ID', encodedObservation.id, [encodedObservation, { ...encodedObservation }]],
  ['out-of-scope encoded ID', encodedObservation.id, [{ ...encodedObservation, division: otherDivision }]],
  ['mismatched estate and division', encodedObservation.id, [{ ...encodedObservation, estate: otherEstate }]],
  ['literal escape that would change the ID', 'OBS%2F006', [{ ...encodedObservation, id: 'OBS%2F006' }, encodedObservation]],
  ['dot segment', '..', [{ ...encodedObservation, id: '..' }]],
  ['unpaired surrogate', 'OBS\uD800', [{ ...encodedObservation, id: 'OBS\uD800' }]],
])('withholds the link for an observation with a %s on the list and Details', async (_label, id, observations) => {
  const referral = { ...source, observation: { ...source.observation, id } }
  renderReferrals('', async () => ({ ...workspace, referrals: [referral], observations }))
  const table = await screen.findByRole('table', { name: 'Expert referrals' })
  expect(within(table).getByText(`${id} · unavailable`)).toBeVisible()
  expect(within(table).queryByRole('link')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'View diagnosis details' }))
  expect(await screen.findByText(`${id} · unavailable`)).toBeVisible()
  expect(screen.queryByRole('link', { name: id })).not.toBeInTheDocument()
  expect(screen.queryByText(otherDivision.name)).not.toBeInTheDocument()
  expect(screen.queryByText(otherEstate.name)).not.toBeInTheDocument()
})

it('shows Details loading and recovers a failed workspace read through retry', async () => {
  const getWorkspace = vi.fn<ReviewPort['getWorkspace']>()
    .mockRejectedValueOnce(new Error('Workspace unavailable'))
    .mockResolvedValueOnce(workspace)
  renderReferrals('', getWorkspace, reviewPreviewPaths.expertDiagnosis('REF-006'))
  expect(screen.getByLabelText('Loading expert diagnosis')).toHaveAttribute('aria-busy', 'true')
  const alert = await screen.findByRole('alert')
  expect(screen.queryByRole('heading', { name: 'Recorded diagnosis' })).not.toBeInTheDocument()
  await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Expert Diagnosis · REF-006' })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
})

it('preserves the sent context independently of a keyboard-selected referral through diagnosis return', async () => {
  renderReferrals('?sent=REF-042')
  const user = userEvent.setup()
  const button = await screen.findByRole('button', { name: 'REF-023' })
  button.focus()
  await user.keyboard(' ')
  expect(button).toHaveFocus()
  expect(button).toHaveAttribute('aria-pressed', 'true')
  const details = screen.getByRole('link', { name: 'View diagnosis details' })
  expect(details).toHaveAttribute('href', referralsPath + '/REF-023/diagnosis?sent=REF-042&selected=REF-023')
  await user.click(details)
  await user.click(await screen.findByRole('link', { name: 'Back to Expert Referrals' }))
  expect(await screen.findByRole('heading', { name: 'REF-023 progress' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'REF-042' })).toHaveAttribute('aria-pressed', 'false')
})

it.each(['REF-OUTSIDE', 'REF-DUPLICATE', '..', 'REF-023&selected=REF-006'])('ignores an unavailable or ambiguous selected context %s', async (selected) => {
  const outside = { ...workspace.referrals[0], id: 'REF-OUTSIDE', observation: { ...workspace.referrals[0].observation, estate: { id: 'outside', name: 'Outside' } } }
  const duplicate = { ...workspace.referrals[0], id: 'REF-DUPLICATE' }
  renderReferrals('?sent=REF-042&selected=' + selected, async () => ({ ...workspace, referrals: [...workspace.referrals, outside, duplicate, { ...duplicate }] }))
  expect(await screen.findByRole('heading', { name: 'REF-042 progress' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'View diagnosis details' })).toHaveAttribute('href', referralsPath + '/REF-042/diagnosis?sent=REF-042')
})
