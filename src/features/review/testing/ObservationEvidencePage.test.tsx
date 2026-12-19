import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'
import { AppError } from '@/shared/api'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { observationEvidencePath, observationPath } from '../dev/reviewPreviewPaths'
import type { ObservationReview } from '../domain/models'
import { ObservationEvidencePage } from '../presentation/pages/ObservationEvidencePage'
import { ObservationReviewPage } from '../presentation/pages/ObservationReviewPage'
import { ReviewContext } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from './dashboardWorkspace'
import { getObservationReviewFixture } from './observationDetailsFixture'

const details = `${observationPath}/OBS-005`
const route = `${details}/evidence?revision=OBSR-005-2`
const unavailable = 'Evidence viewer unavailable in this preview'

function renderHandoff(path = route, {
  getWorkspace = async () => dashboardWorkspace,
  getObservationReview = getObservationReviewFixture,
}: Pick<Partial<ReviewPort>, 'getWorkspace' | 'getObservationReview'> = {}) {
  const unexpected = vi.fn(async () => { throw new Error('Unexpected workflow operation') })
  const port: ReviewPort = {
    getWorkspace: vi.fn(getWorkspace), getObservationReview: vi.fn(getObservationReview),
    claim: unexpected, verify: unexpected, flag: unexpected, requestCorrection: unexpected, refer: unexpected,
    approveCorrection: unexpected, rejectCorrection: unexpected, simulateRevisionApplied: unexpected,
    simulateResubmission: unexpected, recordExpertDiagnosis: unexpected, closeExpertCase: unexpected,
    quarantineDivision: unexpected, releaseDivisionQuarantine: unexpected, endProcess: unexpected, exportList: unexpected,
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } })
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <ReviewContext.Provider value={{ port, demo: true, clock: fixedClock('2026-10-21T10:00:00+05:30') }}>
          <Routes>
            <Route path={`${observationPath}/:observationId`} element={<ObservationReviewPage preview />} />
            <Route path={`${observationPath}/:observationId/evidence`} element={<ObservationEvidencePage />} />
          </Routes>
        </ReviewContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { port, client, unexpected }
}

it('hands off the recorded submitted revision and returns with the queue context', async () => {
  const review = await getObservationReviewFixture('OBS-005')
  const newer = { ...review.revisions[1], id: 'OBSR-005-3', number: 3, photo: { imageId: 'IMG-014', altText: 'Unrelated later evidence' } }
  const input = { ...review, revisions: [...review.revisions, newer] }
  const before = structuredClone(input)
  const { client, unexpected } = renderHandoff(`${details}?status=resubmitted`, { getObservationReview: async () => input })
  const link = await screen.findByRole('link', { name: 'Open evidence viewer' })
  expect(link).toHaveAttribute('href', `${details}/evidence?status=resubmitted&revision=OBSR-005-2`)
  const user = userEvent.setup()
  await user.click(link)
  expect(await screen.findByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  expect(screen.getByRole('img', { name: /revision 2/i })).toBeVisible()
  expect(screen.queryByRole('img', { name: newer.photo.altText })).not.toBeInTheDocument()
  const enlarge = screen.getByRole('button', { name: 'Enlarge evidence' })
  enlarge.focus()
  await user.keyboard('{Enter}')
  const dialog = await screen.findByRole('dialog', { name: 'Expanded evidence image' })
  expect(within(dialog).getByRole('img', { name: /revision 2/i })).toBeVisible()
  await user.keyboard('{Escape}')
  expect(dialog).not.toBeInTheDocument()
  expect(enlarge).toHaveFocus()
  const back = screen.getByRole('link', { name: 'Back to observation review' })
  expect(back).toHaveAttribute('href', `${details}?status=resubmitted`)
  await user.click(back)
  expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
  expect(client.getMutationCache().getAll()).toEqual([])
  expect(unexpected).not.toHaveBeenCalled()
  expect(input).toEqual(before)
})

it('opens the single recorded revision', async () => {
  renderHandoff(`${observationPath}/OBS-014`)
  await userEvent.click(await screen.findByRole('link', { name: 'Open evidence viewer' }))
  expect(await screen.findByRole('heading', { name: 'Revision 1 · OBSR-014-1' })).toBeVisible()
  expect(screen.getByRole('img', { name: /revision 1/i })).toBeVisible()
})

it('opens an explicitly requested historical snapshot while the latest revision remains available', async () => {
  renderHandoff(`${details}/evidence?revision=OBSR-005-1`)
  expect(await screen.findByRole('heading', { name: 'Revision 1 · OBSR-005-1' })).toBeVisible()
  expect(screen.getByRole('img', { name: /revision 1/i })).toBeVisible()
  expect(screen.queryByRole('img', { name: /revision 2/i })).not.toBeInTheDocument()
})

it.each([
  ['missing photo', null, 'No evidence available.'],
  ['unavailable image', { imageId: 'IMG-UNAVAILABLE', altText: 'Absent' }, 'Evidence illustration unavailable.'],
  ['malformed photo', { imageId: 'IMG-005', altText: null }, 'No evidence available.'],
])('shows %s on the requested revision without falling back', async (_scenario, photo, message) => {
  const review = await getObservationReviewFixture('OBS-005')
  const input = { ...review, revisions: [review.revisions[0], { ...review.revisions[1], photo }] } as ObservationReview
  renderHandoff(route, { getObservationReview: async () => input })
  expect(await screen.findByText(message)).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Enlarge evidence' })).not.toBeInTheDocument()
})

it('withholds a non-fixture image and its source metadata', async () => {
  const review = await getObservationReviewFixture('OBS-005')
  const sourceUrl = 'https://example.test/private-image'
  const read = async () => ({ ...review, evidence: review.evidence && {
    ...review.evidence, imageSource: { ...review.evidence.imageSource, kind: 'licensed_photo' as const, sourceUrl },
  } })
  renderHandoff(route, { getObservationReview: read })
  expect(await screen.findByText('Evidence illustration unavailable.')).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Enlarge evidence' })).not.toBeInTheDocument()
  expect(screen.queryByText(sourceUrl)).not.toBeInTheDocument()
})

it.each([
  ['duplicate revision ID', (review: ObservationReview) => [review.revisions[0], review.revisions[1], { ...review.revisions[1], number: 3 }]],
  ['duplicate revision number', (review: ObservationReview) => [...review.revisions, { ...review.revisions[1], id: 'ANOTHER' }]],
  ['different observation', (review: ObservationReview) => [review.revisions[0], { ...review.revisions[1], observationId: 'OBS-014' }]],
  ['unknown revision', (review: ObservationReview) => [review.revisions[0]]],
])('withholds an unavailable revision with %s', async (_scenario, revisions) => {
  const review = await getObservationReviewFixture('OBS-005')
  renderHandoff(route, { getObservationReview: async () => ({ ...review, revisions: revisions(review) }) })
  expect(await screen.findByRole('heading', { name: unavailable })).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
})

it.each(['missing observation', 'wrong pair', 'duplicate observation'])('guards direct entry for %s', async (scenario) => {
  const original = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-005')!
  const otherEstate = { ...original.estate, id: 'EST-OTHER' }
  const observations = scenario === 'missing observation' ? [] : scenario === 'duplicate observation' ? [original, original]
    : [{ ...original, estate: otherEstate }]
  const getWorkspace = async () => ({ ...dashboardWorkspace, estates: [...dashboardWorkspace.estates, otherEstate], observations })

  const { port } = renderHandoff(route, { getWorkspace })
  expect(await screen.findByRole('heading', { name: unavailable })).toBeVisible()
  expect(port.getObservationReview).not.toHaveBeenCalled()
})

it('withholds the handoff link when the Review detail and workspace pairs differ', async () => {
  const review = await getObservationReviewFixture('OBS-005')
  const read = async () => ({ ...review, observation: { ...review.observation, division: { ...review.observation.division, id: 'DIV-OTHER' } } })
  const { client } = renderHandoff(details, { getObservationReview: read })
  await screen.findByRole('heading', { name: 'Observation Review · OBS-005' })
  await vi.waitFor(() => expect(client.isFetching()).toBe(0))
  expect(screen.queryByRole('link', { name: 'Open evidence viewer' })).not.toBeInTheDocument()
})

it('withholds viewer content and the details return link when the read returns a different pair', async () => {
  const review = await getObservationReviewFixture('OBS-005')
  const read = async () => ({ ...review, observation: { ...review.observation, division: { ...review.observation.division, id: 'DIV-OTHER' } } })
  renderHandoff(route, { getObservationReview: read })
  expect(await screen.findByRole('heading', { name: unavailable })).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Back to observation review' })).not.toBeInTheDocument()
})

it('round-trips encoded observation and revision IDs through the router', async () => {
  const id = 'OBS/005 % Leaf'
  const revisionId = 'REV/+ & 2'
  const review = await getObservationReviewFixture('OBS-005')
  const observation = { ...review.observation, id }
  const read = vi.fn(async () => ({ ...review, observation, revisions: [{ ...review.revisions[1], id: revisionId, observationId: id }] }))
  const getWorkspace = async () => ({ ...dashboardWorkspace, observations: [observation] })
  renderHandoff(observationEvidencePath(id, revisionId), { getWorkspace, getObservationReview: read })
  expect(await screen.findByRole('heading', { name: `Revision 2 · ${revisionId}` })).toBeVisible()
  expect(read).toHaveBeenCalledWith(id, expect.any(AbortSignal))
  expect(observationEvidencePath('OBS%2F005', revisionId)).toBeUndefined()
})

it.each([
  `${details}/evidence`, `${details}/evidence?revision`, `${details}/evidence?revision=`,
  `${route}&revision=OBSR-005-1`, `${route}&%72evision=OBSR-005-1`, `${route}&%72evision=`,
  `${observationPath}/OBS%252F005/evidence?revision=REV`,
])('rejects malformed direct references without a read (%s)', async (path) => {
  const { port } = renderHandoff(path)
  expect(await screen.findByRole('heading', { name: unavailable })).toBeVisible()
  expect(port.getWorkspace).not.toHaveBeenCalled()
  expect(port.getObservationReview).not.toHaveBeenCalled()
})

async function readWithRevisionId(revisionId: string): Promise<ObservationReview> {
  const review = await getObservationReviewFixture('OBS-005')
  const revision = {
    ...review.revisions[1], id: revisionId,
    photo: { imageId: 'IMG-005', altText: 'Exact revision illustration' },
  }
  return { ...review, revisions: [review.revisions[0], revision] }
}

it.each([
  ['AUDIT-%ZZ', 'AUDIT-%ZZ'],
  ['AUDIT-%FF', 'AUDIT-\uFFFD'],
  ['AUDIT-%', 'AUDIT-%'],
  ['AUDIT-%A', 'AUDIT-%A'],
  ['AUDIT-%E2%82', 'AUDIT-\uFFFD'],
  ['AUDIT-%C2%41', 'AUDIT-\uFFFDA'],
])('rejects malformed query value %s even when it could select %s', async (raw, revisionId) => {
  const { port } = renderHandoff(`${details}/evidence?revision=${raw}`, {
    getObservationReview: () => readWithRevisionId(revisionId),
  })
  expect(await screen.findByRole('heading', { name: unavailable })).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(port.getWorkspace).not.toHaveBeenCalled()
  expect(port.getObservationReview).not.toHaveBeenCalled()
})

it.each([
  ['revision=OBSR-005-2', 'OBSR-005-2'],
  ['revision=AUDIT-%25ZZ', 'AUDIT-%ZZ'],
  ['revision=AUDIT-%EF%BF%BD', 'AUDIT-\uFFFD'],
  ['%72evision=REV%2f%2B+%26%3F%23%3D%25%252F', 'REV/+ &?#=%%2F'],
  ['revision=REV%2F%2B%20%26%3F%23%3D%25%252F', 'REV/+ &?#=%%2F'],
  ['revision=REV=caf%C3%A9', 'REV=café'],
])('shows only the exact revision for %s', async (query, revisionId) => {
  renderHandoff(`${details}/evidence?${query}`, { getObservationReview: () => readWithRevisionId(revisionId) })
  expect(await screen.findByRole('heading', { name: `Revision 2 · ${revisionId}` })).toBeVisible()
  expect(screen.getAllByRole('img')).toEqual([screen.getByRole('img', { name: 'Exact revision illustration' })])
})

it('shows workspace loading and lets the reader retry a transient error', async () => {
  const getWorkspace = vi.fn(async () => dashboardWorkspace).mockRejectedValueOnce(new AppError('unavailable', 'Workspace read failed.'))
  renderHandoff(route, { getWorkspace })
  expect(screen.getByLabelText('Loading evidence workspace')).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  expect(getWorkspace).toHaveBeenCalledTimes(2)
})
