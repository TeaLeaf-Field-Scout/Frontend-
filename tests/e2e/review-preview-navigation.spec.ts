import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.js'

const appURL = registerTestServer(test, { fixtureAuth: true })
const queue = '/dev/reviews'
const details = `${queue}/observations/OBS-005`
const compare = `${details}/compare`
const workflowAction = /^(Claim for Review|Start Review|Verify|Flag|Request Correction|Refer|Reopen|End Process|Approve|Reject)\b/i

declare global {
  interface Window {
    observationReadGates?: Array<{
      id: string
      signal?: AbortSignal
      release: () => void
      completed: boolean
    }>
  }
}

async function expectNoWorkflowActions(page: Page) {
  const main = page.getByRole('main')
  await expect(main.getByRole('button', { name: workflowAction })).toHaveCount(0)
  await expect(main.getByRole('link', { name: workflowAction })).toHaveCount(0)
}

async function expectNoPageOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
  )).toBeLessThanOrEqual(0)
}

async function expectDetailsLayout(page: Page, stacked: boolean) {
  const names = ['Evidence', 'Referral and expert diagnosis', 'Observation', 'Review history', 'Revision history', 'Decision history']
  const [evidence, referral, observation, history, revisions, decisions] = await Promise.all(names.map(async (name) => {
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name, level: 2, exact: true }) })
    await expect(card).toBeVisible()
    const box = await card.boundingBox()
    if (!box) throw new Error(`No layout box for ${name}`)
    return box
  }))

  expect(referral.x).toBeCloseTo(evidence.x, 0)
  expect(referral.y).toBeGreaterThan(evidence.y + evidence.height)
  expect(history.x).toBeCloseTo(observation.x, 0)
  expect(history.y).toBeGreaterThan(observation.y + observation.height)
  if (stacked) {
    expect(observation.x).toBeCloseTo(evidence.x, 0)
    expect(observation.y).toBeGreaterThan(referral.y + referral.height)
  } else {
    expect(observation.x).toBeGreaterThan(evidence.x + evidence.width)
    expect(observation.y).toBeCloseTo(evidence.y, 0)
    expect(observation.width).toBeCloseTo(evidence.width, 0)
  }
  expect(revisions.x).toBeCloseTo(evidence.x, 0)
  expect(revisions.width).toBeCloseTo(observation.x + observation.width - evidence.x, 0)
  expect(revisions.y).toBeGreaterThan(Math.max(referral.y + referral.height, history.y + history.height))
  expect(decisions.x).toBeCloseTo(revisions.x, 0)
  expect(decisions.width).toBeCloseTo(revisions.width, 0)
  expect(decisions.y).toBeGreaterThan(revisions.y + revisions.height)
}

test('loads Details directly and after refresh, then uses the Compare and Queue links', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const unexpectedRequests: string[] = []
  const origin = new URL(appURL(queue)).origin
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && (request.method() !== 'GET'
      || ['fetch', 'xhr'].includes(request.resourceType()) || new URL(request.url()).origin !== origin)) {
      unexpectedRequests.push(`${request.method()} ${request.url()}`)
    }
  })
  await page.goto(appURL(`${details}?status=resubmitted&start=1`))
  const heading = page.getByRole('heading', { name: 'Observation Review · OBS-005' })
  await expect(heading).toBeVisible()
  await page.reload()
  await expect(heading).toBeVisible()
  await expect(page.getByText('Resubmitted', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claim for Review' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'End Process' })).toHaveCount(0)
  const main = page.getByRole('main')
  for (const metadata of [
    'Riverbend Tea Estate (EST-002)', 'East Hills (DIV-005)', 'Hiruni Nadeesha (USR-009)',
    '06 Oct 2026 · 13:15', 'Blister blight (DIS-001)', '±10 m', 'Independent observation',
  ]) {
    await expect(main.getByText(metadata, { exact: true })).toBeVisible()
  }
  const evidence = main.getByRole('img', { name: 'Synthetic tea leaf evidence placeholder for OBS-005, revision 2' })
  await expect(evidence).toBeVisible()
  await expect(evidence).toHaveAccessibleDescription('Synthetic demonstration evidence')
  await expect(main.getByRole('img', { name: /OBS-005, revision 1/ })).toHaveCount(0)
  await expect(main.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  await expect(main.getByText('Latest submitted', { exact: true })).toBeVisible()
  await expect(main.getByText('Pending candidate', { exact: true })).toBeVisible()
  await expect(main.getByText('Evidence received', { exact: true }).locator('+ dd')).toHaveText('Not recorded')
  const revisions = main.getByRole('table', { name: 'Submitted revisions' })
  await expect(revisions.getByRole('row', { name: /OBSR-005-1.*Original submission/ })).toBeVisible()
  await expect(revisions.getByRole('row', { name: /OBSR-005-2.*Latest submitted.*Pending candidate/ })).toBeVisible()
  const decisions = main.getByRole('table', { name: 'Decisions on this observation' })
  await expect(decisions.getByRole('row', { name: /OBSR-005-1.*Correction requested.*Retake clearer image/i })).toBeVisible()
  await expect(decisions.getByRole('row', { name: /OBSR-005-2/ })).toHaveCount(0)
  await expectDetailsLayout(page, false)
  await expectNoPageOverflow(page)
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumb.getByRole('link', { name: 'Review', exact: true })).toHaveAttribute('href', `${queue}/dashboard`)
  await expect(breadcrumb.getByRole('link', { name: 'Observation Review' })).toHaveAttribute('href', `${queue}?status=resubmitted`)
  await expect(breadcrumb.getByText('OBS-005')).toHaveAttribute('aria-current', 'page')
  const sidebar = page.getByRole('navigation', { name: 'Main' })
  await expect(sidebar.getByRole('link')).toHaveText([
    'Dashboard', 'Fieldwork Assignments', 'Observation Review', 'Corrections', 'Expert Referrals', 'Quarantine', 'Decision History',
  ])
  const queueLink = sidebar.getByRole('link', { name: 'Observation Review' })
  await expect(queueLink).toHaveClass(/active/)
  await expect(queueLink).not.toHaveAttribute('aria-current', 'page')

  await page.getByRole('link', { name: 'Compare Versions', exact: true }).click()
  await expect(page).toHaveURL(appURL(`${compare}?status=resubmitted`))
  await expect(page.getByRole('heading', { name: 'Compare Versions · OBS-005' })).toBeVisible()
  await expectNoWorkflowActions(page)
  await expect(queueLink).toHaveClass(/active/)
  await expect(queueLink).not.toHaveAttribute('aria-current', 'page')
  await expect(breadcrumb.getByRole('link', { name: 'OBS-005' })).toHaveAttribute('href', `${details}?status=resubmitted`)
  await expect(breadcrumb.getByText('Compare Versions')).toHaveAttribute('aria-current', 'page')
  await breadcrumb.getByRole('link', { name: 'OBS-005' }).click()
  await expect(heading).toBeVisible()
  await expect(revisions.getByRole('row', { name: /OBSR-005-2.*Pending candidate/ })).toBeVisible()
  await expect(decisions.getByRole('row', { name: /OBSR-005-1.*Retake clearer image/ })).toBeVisible()
  await expect(main.getByText('Resubmitted', { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Back to Queue' }).click()
  await expect(page).toHaveURL(appURL(`${queue}?status=resubmitted`))
  await expect(queueLink).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
  expect(unexpectedRequests).toEqual([])
  expect(await page.evaluate(() => ({
    local: Object.entries(localStorage), session: Object.entries(sessionStorage), cookie: document.cookie,
  }))).toEqual({ local: [], session: [], cookie: '' })
})

test('ignores a late Details read after switching observations and reads afresh on return', async ({ page }) => {
  const unexpectedRequests: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET' || ['fetch', 'xhr'].includes(request.resourceType())) {
      unexpectedRequests.push(`${request.method()} ${request.url()}`)
    }
  })

  await page.route('**/src/features/review/testing/observationDetailsFixture.ts*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const fixtureExport = 'export const getObservationReviewFixture ='
    expect(source).toContain(fixtureExport)
    // Deliberately let the fixture finish even after abort, like an adapter that replies late.
    await route.fulfill({ response, body: `${source.replace(fixtureExport, 'const readFixture =')}
      window.observationReadGates = [];
      export async function getObservationReviewFixture(id, signal) {
        const snapshot = await readFixture(id, signal);
        const gate = { id, signal, completed: false };
        await new Promise(resolve => {
          gate.release = resolve;
          window.observationReadGates.push(gate);
        });
        gate.completed = true;
        return snapshot;
      }` })
  })

  async function openPendingRead(id: string) {
    const firstNewGate = await page.evaluate(() => window.observationReadGates?.length ?? 0)
    await page.getByRole('link', { name: id, exact: true }).click()
    await expect(page).toHaveURL(appURL(`${queue}/observations/${id}`))
    await expect(page.getByLabel('Loading observation review')).toHaveAttribute('aria-busy', 'true')

    // Strict Mode can create a cancelled mount read before the active read.
    const handle = await page.waitForFunction(({ id, firstNewGate }) => {
      const index = window.observationReadGates?.findIndex((gate, index) =>
        index >= firstNewGate && gate.id === id && gate.signal?.aborted === false,
      ) ?? -1
      return index === -1 ? null : { index }
    }, { id, firstNewGate })
    const gate = await handle.jsonValue()
    await handle.dispose()
    if (!gate) throw new Error(`No active fixture read for ${id}`)
    return gate.index
  }

  async function finishRead(index: number) {
    await page.evaluate((index) => window.observationReadGates![index].release(), index)
    await expect.poll(() => page.evaluate((index) => window.observationReadGates?.[index]?.completed, index)).toBe(true)
  }

  await page.goto(appURL(queue))
  const outdatedRead = await openPendingRead('OBS-005')
  await page.goBack()
  await expect(page).toHaveURL(appURL(queue))
  const currentRead = await openPendingRead('OBS-014')
  await expect.poll(() => page.evaluate((index) => window.observationReadGates?.[index]?.signal?.aborted, outdatedRead)).toBe(true)
  await expect(page.getByRole('table', { name: 'Submitted revisions' })).toHaveCount(0)

  await finishRead(currentRead)
  const currentHeading = page.getByRole('heading', { name: 'Observation Review · OBS-014' })
  const currentRevision = page.getByRole('heading', { name: 'Revision 1 · OBSR-014-1' })
  await expect(currentHeading).toBeVisible()
  await expect(currentRevision).toBeVisible()

  await finishRead(outdatedRead)
  await expect(currentHeading).toBeVisible()
  await expect(currentRevision).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toHaveCount(0)

  await page.goBack()
  await expect(page).toHaveURL(appURL(queue))
  const returnRead = await openPendingRead('OBS-005')
  expect(returnRead).toBeGreaterThan(outdatedRead)
  await finishRead(returnRead)
  await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claim for Review' })).toBeVisible()
  expect(unexpectedRequests).toEqual([])
})

test('loads Compare directly on a narrow screen, survives refresh and handles unknown IDs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(appURL(compare))
  const heading = page.getByRole('heading', { name: 'Compare Versions · OBS-005' })
  await expect(heading).toBeVisible()
  await page.reload()
  await expect(heading).toBeVisible()
  await expect(page.getByRole('table', { name: 'Field differences between OBSR-005-1 and OBSR-005-2' })).toBeVisible()
  const previous = await page.getByRole('region', { name: 'Previous revision: OBSR-005-1' }).boundingBox()
  const compared = await page.getByRole('region', { name: 'Compared revision: OBSR-005-2' }).boundingBox()
  expect(compared!.y).toBeGreaterThan(previous!.y + previous!.height)
  await expectNoPageOverflow(page)
  const differences = page.getByRole('region', { name: 'Revision differences scroll area' })
  expect(await differences.evaluate((element) => element.scrollWidth)).toBeGreaterThan(await differences.evaluate((element) => element.clientWidth))
  await differences.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => differences.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  const enlarge = page.getByRole('button', { name: 'Enlarge evidence for OBSR-005-2' })
  await enlarge.scrollIntoViewIfNeeded()
  await expect(enlarge).toBeInViewport()
  await page.getByRole('link', { name: 'Back to observation' }).click()
  await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
  await expectDetailsLayout(page, true)
  await expectNoPageOverflow(page)
  const decisions = page.getByRole('region', { name: 'Decisions on this observation scroll area' })
  expect(await decisions.evaluate((element) => element.scrollWidth)).toBeGreaterThan(await decisions.evaluate((element) => element.clientWidth))
  await decisions.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => decisions.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)

  for (const suffix of ['', '/compare']) {
    await page.goto(appURL(`${queue}/observations/OBS-999${suffix}`))
    await expect(page.getByRole('heading', { name: 'This record could not be found' })).toBeVisible()
  }
})

test('links the Dashboard and Queue observations while deferring unrelated destinations', async ({ page }) => {
  await page.goto(appURL(`${queue}/dashboard`))
  const oldest = page.getByRole('table', { name: 'Oldest awaiting review' })
  await expect(oldest.getByRole('link', { name: 'OBS-022', exact: true })).toHaveAttribute('href', `${queue}/observations/OBS-022`)
  await expect(page.getByRole('main').getByRole('link', { name: 'Fieldwork Assignments' })).toHaveAttribute('href', `${queue}/assignments`)
  await expect(page.getByRole('link', { name: /Open corrections/ })).toHaveAttribute('href', `${queue}/corrections`)
  await expect(page.getByRole('link', { name: /Active referrals/ })).toHaveAttribute('href', `${queue}/referrals`)
  await expect(page.getByRole('link', { name: /QUA-002 released, pending ingest/ })).toHaveAttribute('href', `${queue}/quarantine`)
  await expect(page.getByRole('link', { name: /OBS-024 flagged/ })).toHaveAttribute('href', `${queue}/observations/OBS-024`)
  await oldest.getByRole('link', { name: 'View details for OBS-022' }).click()
  await expect(page.getByRole('heading', { name: 'Observation Review · OBS-022' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Queue' }).click()
  const table = page.getByRole('table', { name: 'Observations awaiting or completed review' })
  const observation = table.getByRole('link', { name: 'OBS-005', exact: true })
  await observation.focus()
  await expect(observation).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
})

for (const [observationId, caseId, diagnosis] of [
  ['OBS-006', 'CASE-006', 'Diagnosed'],
  ['OBS-042', 'CASE-042', 'Diagnosed'],
  ['OBS-023', 'CASE-023', 'Awaiting diagnosis'],
] as const) {
  test(`shows the recorded referral and diagnosis state for ${observationId}`, async ({ page }) => {
    await page.goto(appURL(`${queue}/observations/${observationId}`))
    await expect(page.getByRole('heading', { name: `Observation Review · ${observationId}` })).toBeVisible()
    const referral = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Referral and expert diagnosis' }) })
    await expect(referral.getByText(caseId, { exact: true })).toBeVisible()
    await expect(referral.getByText('Dr Tara Wijesinghe', { exact: true })).toBeVisible()
    await expect(referral.getByText(diagnosis, { exact: true }).and(referral.locator('dd'))).toBeVisible()
    if (diagnosis === 'Diagnosed') {
      await expect(referral.getByText('Grey blight (DIS-002)', { exact: true })).toBeVisible()
      await expect(referral.getByText('Expert-reviewed demo diagnosis; not machine-generated', { exact: true })).toBeVisible()
    } else {
      await expect(referral.getByRole('heading', { name: 'Recorded expert diagnosis' })).toHaveCount(0)
    }
    await expect(page.getByRole('button', { name: 'End Process' })).toBeVisible()
    await expect(page.getByRole('button', { name: /record diagnosis|close case/i })).toHaveCount(0)
  })
}

test('compares stable revision IDs and enlarges synthetic evidence by keyboard on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(appURL(`${compare}?start=1`))
  const previous = page.getByRole('region', { name: 'Previous revision: OBSR-005-1' })
  const latest = page.getByRole('region', { name: 'Compared revision: OBSR-005-2' })
  await expect(previous.getByText('Original submission', { exact: true })).toBeVisible()
  await expect(latest.getByText('Latest submitted', { exact: true })).toBeVisible()
  await expect(latest.getByText('Pending candidate', { exact: true })).toBeVisible()
  await expect(latest.getByText('Resubmitted', { exact: true })).toBeVisible()
  await expect(page.getByText(/effective revision|currently reviewing/i)).toHaveCount(0)
  const previousBox = await previous.boundingBox()
  const latestBox = await latest.boundingBox()
  expect(latestBox!.x).toBeGreaterThan(previousBox!.x + previousBox!.width)
  expect(latestBox!.y).toBeCloseTo(previousBox!.y, 0)
  await expectNoPageOverflow(page)

  const leftSelector = page.getByRole('combobox', { name: 'Previous revision' })
  const rightSelector = page.getByRole('combobox', { name: 'Compared revision' })
  await expect(leftSelector).toHaveValue('OBSR-005-1')
  await expect(rightSelector).toHaveValue('OBSR-005-2')
  await rightSelector.selectOption('OBSR-005-1')
  await expect(page.getByText('Select two different revisions.')).toBeVisible()
  await page.getByRole('button', { name: 'Inspect OBSR-005-2' }).click()
  await expect(rightSelector).toHaveValue('OBSR-005-2')

  const differences = page.getByRole('table', { name: 'Field differences between OBSR-005-1 and OBSR-005-2' })
  await expect(differences.getByRole('row', { name: /Field notes.*Synthetic field note.*Updated synthetic symptom description.*Changed/ })).toBeVisible()
  await expect(differences.getByRole('row', { name: /Evidence reference IMG-005 IMG-005 No change/ })).toBeVisible()
  await expect(page.getByText('1 field changed', { exact: true })).toBeVisible()
  const history = page.getByRole('table', { name: 'Revision history' })
  await expect(history.getByRole('row', { name: /OBSR-005-1.*DEC-007.*Retake clearer image/ })).toBeVisible()
  await expect(history.getByRole('row', { name: /OBSR-005-2.*No decisions recorded/ })).toBeVisible()

  const trigger = latest.getByRole('button', { name: 'Enlarge evidence for OBSR-005-2' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Evidence illustration · OBSR-005-2' })
  const close = dialog.getByRole('button', { name: 'Close dialog' })
  await expect(close).toBeFocused()
  await expect(dialog.getByRole('img', { name: /OBS-005, revision 2/ })).toHaveAccessibleDescription('Synthetic demonstration evidence')
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expectNoWorkflowActions(page)
})

test('shows only the submitted snapshot on a single-revision comparison', async ({ page }) => {
  await page.goto(appURL(`${queue}/observations/OBS-013/compare`))
  await expect(page.getByRole('heading', { name: 'Compare Versions · OBS-013' })).toBeVisible()
  await expect(page.getByText('No previous version')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Submitted revision: OBSR-013-1' })).toContainText('No evidence available.')
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('table', { name: /Field differences/ })).toHaveCount(0)
  await expectNoWorkflowActions(page)
  await page.getByRole('link', { name: 'Back to observation' }).click()
  await expect(page.getByText('No evidence available.')).toBeVisible()
  await expect(page.getByText('No expert referral recorded.')).toBeVisible()
})
