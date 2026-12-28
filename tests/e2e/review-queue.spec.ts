import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const queuePath = '/dev/reviews'
const dashboardPath = '/dev/reviews/dashboard'

for (const width of [320, 1280]) {
  test(`FM-B01 scoped reads and active Queue panel at ${width}px`, async ({ page, browser }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    const observationId = 'OBS synthetic/long identifier for responsive review'
    const correctionId = 'COR synthetic/long identifier for responsive review'
    await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
      const response = await route.fetch()
      // Inject only test-local fixtures in the served module; canonical source is untouched.
      const fixture = `
        const observation = { ...dashboardWorkspace.observations[0], id: ${JSON.stringify(observationId)},
          reviewStatus: 'submitted', capturedAt: '2026-10-01T08:00:00+05:30', archivedAt: null };
        const correction = { ...dashboardWorkspace.corrections[0], id: ${JSON.stringify(correctionId)}, observation };
        dashboardWorkspace.observations = [...dashboardWorkspace.observations, observation,
          { ...observation, id: 'FM-B01-outside', estate: { id: 'outside', name: 'Outside' } }];
        dashboardWorkspace.corrections = [...dashboardWorkspace.corrections, correction,
          { ...correction, id: 'FM-B01-outside-correction', observation: { ...observation, estate: { id: 'outside', name: 'Outside' } } }];`
      await route.fulfill({ response, body: `${await response.text()}\n${fixture}` })
    })
    const noPageOverflow = async () => {
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBeLessThanOrEqual(width)
    }
    await page.goto(appURL(dashboardPath))
    await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Awaiting review' }).getByText('4', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Open corrections' }).getByText('3', { exact: true })).toBeVisible()
    await expect(page.getByText('FM-B01-outside', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: observationId, exact: true })).toHaveAttribute('href', `/dev/reviews/observations/${encodeURIComponent(observationId)}`)
    await noPageOverflow()
    if (width === 1280) {
      const awaiting = await page.getByRole('region', { name: 'Awaiting review', exact: true }).boundingBox()
      const corrections = await page.getByRole('region', { name: 'Open corrections', exact: true }).boundingBox()
      expect(awaiting?.height).toBe(corrections?.height)
    }
    await page.screenshot({ path: testInfo.outputPath('dashboard.png'), fullPage: true })

    await page.getByRole('main').getByRole('link', { name: /^Awaiting review\b/ }).click()
    let selected = page.getByRole('tab', { name: /^Submitted\s*4$/, selected: true })
    const assertPanel = async (tab: typeof selected, name: RegExp) => {
      const panel = page.getByRole('tabpanel', { name })
      await expect(panel).toHaveAttribute('id', (await tab.getAttribute('aria-controls'))!)
      await expect(panel).toHaveAttribute('aria-labelledby', (await tab.getAttribute('id'))!)
      await expect(panel.getByRole('table', { name: 'Observations awaiting or completed review' })).toBeVisible()
    }
    await assertPanel(selected, /^Submitted/)
    await selected.focus()
    await page.keyboard.press('ArrowRight')
    selected = page.getByRole('tab', { name: /^In Review\s*2$/, selected: true })
    await expect(selected).toBeFocused()
    await expect(selected).toHaveCSS('box-shadow', /rgba?\(/)
    await assertPanel(selected, /^In Review/)
    await expect(page).toHaveURL(appURL(`${queuePath}?status=in_review`))
    await page.keyboard.press('End')
    selected = page.getByRole('tab', { name: /^Correction Requested/, selected: true })
    await expect(selected).toBeFocused()
    await assertPanel(selected, /^Correction Requested/)
    await page.keyboard.press('Home')
    selected = page.getByRole('tab', { name: /^All\s*16$/, selected: true })
    await assertPanel(selected, /^All/)
    await page.keyboard.press('ArrowRight')
    selected = page.getByRole('tab', { name: /^Submitted\s*4$/, selected: true })
    await assertPanel(selected, /^Submitted/)
    await page.reload()
    await assertPanel(selected, /^Submitted/)
    const scroll = page.getByRole('region', { name: 'Observations awaiting or completed review scroll area' })
    const longLink = scroll.getByRole('link', { name: observationId, exact: true })
    await longLink.scrollIntoViewIfNeeded()
    await expect(longLink).toBeInViewport()
    await page.getByRole('searchbox', { name: 'Search observations' }).fill('not recorded in this workspace')
    const emptyHeading = page.getByRole('heading', { name: 'No observations match these filters' })
    await expect(emptyHeading).toBeVisible()
    const emptyBounds = await emptyHeading.boundingBox()
    const scrollBounds = await scroll.boundingBox()
    expect(emptyBounds && scrollBounds && emptyBounds.x >= scrollBounds.x && emptyBounds.x + emptyBounds.width <= scrollBounds.x + scrollBounds.width).toBe(true)
    const searchBounds = await page.getByRole('searchbox', { name: 'Search observations' }).boundingBox()
    const panelBounds = await page.getByRole('tabpanel', { name: /^Submitted/ }).boundingBox()
    expect(searchBounds && panelBounds && searchBounds.x + searchBounds.width <= panelBounds.x + panelBounds.width).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('queue-empty.png'), fullPage: true })
    await page.getByRole('button', { name: 'Reset filters' }).click()
    await assertPanel(selected, /^Submitted/)
    await noPageOverflow()
    await page.screenshot({ path: testInfo.outputPath('queue.png'), fullPage: true })

    await page.goto(appURL('/dev/reviews/corrections'))
    const correctionTable = page.getByRole('table', { name: 'Correction requests' })
    const link = correctionTable.getByRole('link', { name: correctionId, exact: true })
    await expect(link).toHaveAttribute('href', `/dev/reviews/corrections/${encodeURIComponent(correctionId)}`)
    await expect(page.getByRole('tab', { name: /^Open\s*3$/, selected: true })).toBeVisible()
    await noPageOverflow()
    await page.screenshot({ path: testInfo.outputPath('corrections.png'), fullPage: true })
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: `Correction ${correctionId}` })).toBeVisible()
    await noPageOverflow()
    await page.screenshot({ path: testInfo.outputPath('correction-detail.png'), fullPage: true })
    await page.goBack()
    await expect(link).toBeVisible()
    await page.goForward()
    await expect(page.getByRole('heading', { name: `Correction ${correctionId}` })).toBeVisible()
    await testInfo.attach('viewport', { body: JSON.stringify({ width, height: 900, chromium: browser.version() }), contentType: 'application/json' })
  })
}

test('opens Observation Review directly with the preview banner and sidebar links', async ({ page }) => {
  await page.goto(appURL(queuePath))

  await expect(page).toHaveURL(appURL(queuePath))
  await expect(page.getByRole('heading', { name: 'Observation Review', exact: true })).toBeVisible()
  await expect(page.getByText('Development Preview — Fixture Data', { exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: /^All\s*15$/, selected: true })).toBeVisible()
  const table = page.getByRole('table', { name: 'Observations awaiting or completed review' })
  await expect(table.getByRole('cell', { name: /^OBS-\d+$/ })).toHaveCount(15)

  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  await expect(sidebar.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible()
  await expect(sidebar.getByRole('link', { name: 'Observation Review', exact: true })).toBeVisible()
})

test('updates the sidebar active state when navigating between Observation Review and Dashboard', async ({ page }) => {
  await page.goto(appURL(queuePath))

  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const dashboard = sidebar.getByRole('link', { name: 'Dashboard', exact: true })
  const queue = sidebar.getByRole('link', { name: 'Observation Review', exact: true })
  await expect(queue).toHaveAttribute('aria-current', 'page')
  await expect(dashboard).not.toHaveAttribute('aria-current', 'page')

  await dashboard.click()
  await expect(page).toHaveURL(appURL(dashboardPath))
  await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
  await expect(dashboard).toHaveAttribute('aria-current', 'page')
  await expect(queue).not.toHaveAttribute('aria-current', 'page')

  await queue.click()
  await expect(page).toHaveURL(appURL(queuePath))
  await expect(page.getByRole('heading', { name: 'Observation Review', exact: true })).toBeVisible()
  await expect(queue).toHaveAttribute('aria-current', 'page')
  await expect(dashboard).not.toHaveAttribute('aria-current', 'page')
})

for (const { label, linkName, query, tab } of [
  { label: 'Observation Review', linkName: 'Observation Review', query: '', tab: /^All\s*15$/ },
  { label: 'Awaiting review', linkName: /^Awaiting review\b/, query: '?status=submitted', tab: /^Submitted\s*3$/ },
  { label: 'In review', linkName: /^In review\b/, query: '?status=in_review', tab: /^In Review\s*2$/ },
  { label: 'Verified', linkName: /^Verified\b/, query: '?status=verified', tab: /^Verified\s*2$/ },
  { label: 'View queue', linkName: 'View queue', query: '?status=submitted', tab: /^Submitted\s*3$/ },
]) {
  test(`opens Observation Review from the Dashboard ${label} link`, async ({ page }) => {
    await page.goto(appURL(dashboardPath))

    const main = page.getByRole('main')
    await main.getByRole('link', { name: linkName, exact: true }).click()

    await expect(page).toHaveURL(appURL(`${queuePath}${query}`))
    await expect(main.getByRole('heading', { name: 'Observation Review', exact: true })).toBeVisible()
    await expect(main.getByRole('tab', { name: tab, selected: true })).toBeVisible()
    const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
    await expect(sidebar.getByRole('link', { name: 'Observation Review', exact: true })).toHaveAttribute('aria-current', 'page')
  })
}

const queueTableName = 'Observations awaiting or completed review'

function observationIds(page: Page) {
  return page.getByRole('table', { name: queueTableName }).getByRole('cell', { name: /^OBS-\d+$/ })
}

async function selectFilter(page: Page, label: string, currentValue: string, option: string) {
  await page.getByRole('combobox', { name: `${label}: ${currentValue}`, exact: true }).click()
  await page.getByRole('listbox', { name: label, exact: true }).getByRole('option', { name: option, exact: true }).click()
}

test.describe('Observation Review queue interactions', () => {
  let runtimeErrors: string[]

  test.beforeEach(({ page }) => {
    runtimeErrors = []
    page.on('pageerror', (error) => runtimeErrors.push(error.message))
  })

  test.afterEach(() => {
    expect(runtimeErrors, 'Uncaught browser errors').toEqual([])
  })

  test('updates the status in the URL and preserves the submitted results after refresh', async ({ page }) => {
    await page.goto(appURL(queuePath))

    const submitted = page.getByRole('tab', { name: /^Submitted\s*3$/ })
    const submittedURL = appURL(`${queuePath}?status=submitted`)
    const expectedIds = ['OBS-013', 'OBS-022', 'OBS-031']
    await submitted.click()
    await expect(page).toHaveURL(submittedURL)
    await expect(submitted).toHaveAttribute('aria-selected', 'true')
    await expect(observationIds(page)).toHaveText(expectedIds)

    await page.reload()
    await expect(page).toHaveURL(submittedURL)
    await expect(submitted).toHaveAttribute('aria-selected', 'true')
    await expect(observationIds(page)).toHaveText(expectedIds)

    const all = page.getByRole('tab', { name: /^All\s*15$/ })
    await all.click()
    await expect(page).toHaveURL(appURL(queuePath))
    await expect(all).toHaveAttribute('aria-selected', 'true')
    await expect(observationIds(page)).toHaveCount(15)
  })

  test('searches for OBS-005 and shows the empty state for a nonmatching ID', async ({ page }) => {
    await page.goto(appURL(queuePath))

    const search = page.getByRole('searchbox', { name: 'Search observations' })
    await search.fill('OBS-005')
    await expect(observationIds(page)).toHaveText(['OBS-005'])

    await search.fill('OBS-999')
    await expect(page.getByRole('heading', { name: 'No observations match these filters' })).toBeVisible()
    await expect(observationIds(page)).toHaveCount(0)
  })

  for (const width of [1440, 390]) {
    test(`distinguishes queue empty states and recovers with keyboard Reset at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const unexpectedRequests: string[] = []
      page.on('request', (request) => {
        if (request.method() !== 'GET' || ['fetch', 'xhr'].includes(request.resourceType())) {
          unexpectedRequests.push(`${request.method()} ${request.url()}`)
        }
      })
      let fixtureMode: 'empty' | 'no-resubmitted' | 'normal' = 'empty'
      await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
        const response = await route.fetch()
        const edit = fixtureMode === 'empty'
          ? 'dashboardWorkspace.observations = [];'
          : fixtureMode === 'no-resubmitted'
            ? 'dashboardWorkspace.observations = dashboardWorkspace.observations.filter(row => row.reviewStatus !== "resubmitted");'
            : ''
        await route.fulfill({ response, body: `${await response.text()}\n${edit}` })
      })

      await page.goto(appURL(`${queuePath}?status=submitted&q=OBS-999&page=99`))
      await expect(page.getByRole('heading', { name: 'No observations available in your current workspace' })).toBeVisible()
      await expect(page.getByRole('tab', { name: /^Submitted\s*0$/, selected: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

      fixtureMode = 'no-resubmitted'
      await page.goto(appURL(`${queuePath}?status=resubmitted&q=OBS-999`))
      await expect(page.getByRole('heading', { name: 'No observations match the selected status' })).toBeVisible()
      await expect(page.getByRole('tab', { name: /^Resubmitted\s*0$/, selected: true })).toBeVisible()

      fixtureMode = 'normal'
      const sortQuery = 'sort=observation&direction=descending'
      await page.goto(appURL(`${queuePath}?status=submitted&q=OBS-005&division=DIV-005&${sortQuery}&page=99`))
      await expect(page.getByRole('heading', { name: 'No observations match these filters' })).toBeVisible()
      const reset = page.getByRole('button', { name: 'Reset filters' })
      await expect(reset).toHaveCount(1)
      await reset.focus()
      await expect(reset).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(appURL(`${queuePath}?status=submitted&${sortQuery}`))
      await expect(page.getByRole('tab', { name: /^Submitted\s*3$/, selected: true })).toBeVisible()
      await expect(page.getByRole('columnheader', { name: 'Observation', exact: true })).toHaveAttribute('aria-sort', 'descending')
      await expect(observationIds(page)).toHaveText(['OBS-031', 'OBS-022', 'OBS-013'])
      await expect(reset).toBeDisabled()
      expect(await page.evaluate(() => ({
        local: Object.entries(localStorage), session: Object.entries(sessionStorage), cookie: document.cookie,
      }))).toEqual({ local: [], session: [], cookie: '' })
      expect(unexpectedRequests).toEqual([])
    })
  }

  for (const returnMethod of ['Back to Queue', 'Browser Back']) {
    test(`restores the OBS-005 search through ${returnMethod}`, async ({ page }) => {
      await page.goto(appURL(queuePath))
      const search = page.getByRole('searchbox', { name: 'Search observations' })
      await search.fill('OBS-005')
      await expect(observationIds(page)).toHaveText(['OBS-005'])
      await page.getByRole('link', { name: 'OBS-005', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()

      if (returnMethod === 'Browser Back') await page.goBack()
      else await page.getByRole('link', { name: returnMethod, exact: true }).click()

      await expect(search).toHaveValue('OBS-005')
      await expect(observationIds(page)).toHaveText(['OBS-005'])
    })
  }

  for (const width of [1440, 390]) {
    test(`composes rapid queue changes and keeps the latest search at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(appURL(queuePath))
      const tab = page.getByRole('tab', { name: /^Resubmitted\s*1$/ })
      const search = page.getByRole('searchbox', { name: 'Search observations' })
      await tab.evaluate((button) => {
        const input = document.querySelector('input[aria-label="Search observations"]')
        if (!(button instanceof HTMLButtonElement) || !(input instanceof HTMLInputElement)) {
          throw new Error('Expected queue status and search controls')
        }
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        button.click()
        for (const value of ['OBS-999', 'OBS-005']) {
          setValue?.call(input, value)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
      await expect(page).toHaveURL(appURL(`${queuePath}?status=resubmitted&q=OBS-005`))
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await expect(search).toHaveValue('OBS-005')
      await expect(observationIds(page)).toHaveText(['OBS-005'])
    })

    test(`keeps an intentional reset when an older Details entry returns at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(appURL(`${queuePath}?q=OBS-005`))
      const search = page.getByRole('searchbox', { name: 'Search observations' })
      await page.getByRole('link', { name: 'OBS-005', exact: true }).click()
      const detailsUrl = appURL(`${queuePath}/observations/OBS-005?q=OBS-005`)
      await expect(page).toHaveURL(detailsUrl)
      await page.goBack()
      await expect(search).toHaveValue('OBS-005')
      await page.getByRole('button', { name: 'Reset filters' }).click()
      await expect(page).toHaveURL(appURL(queuePath))
      await expect(observationIds(page)).toHaveCount(15)
      await page.goForward()
      await expect(page).toHaveURL(detailsUrl)
      await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
      await expect(page).toHaveURL(appURL(queuePath))
      await expect(search).toHaveValue('')
      await expect(observationIds(page)).toHaveCount(15)
    })

    test(`restores queue filters and sort through comparison and evidence at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const requests: string[] = []
      page.on('request', (request) => {
        if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
          requests.push(`${request.method()} ${request.url()}`)
        }
      })
      const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
      await page.goto(appURL(queuePath))
      const before = await storage()
      const search = page.getByRole('searchbox', { name: 'Search observations' })
      const row = page.getByRole('link', { name: 'OBS-005', exact: true })
      const tab = page.getByRole('tab', { name: /^Resubmitted\s*1$/ })
      const sort = page.getByRole('columnheader', { name: 'Observation', exact: true })
      await tab.click()
      await search.fill('OBS-005')
      await selectFilter(page, 'Division', 'All', 'East Hills')
      await selectFilter(page, 'Disease', 'All', 'Blister blight')
      await selectFilter(page, 'Field worker', 'All', 'Hiruni Nadeesha')
      await selectFilter(page, 'Source', 'All', 'Independent')
      await selectFilter(page, 'Captured', 'Last 30 days', 'All dates')
      await sort.getByRole('button', { name: 'Observation' }).click()
      await sort.getByRole('button', { name: 'Observation' }).click()
      await expect(sort).toHaveAttribute('aria-sort', 'descending')
      const queueUrl = page.url()
      const expectContext = async () => {
        await expect(page).toHaveURL(queueUrl)
        await expect(search).toHaveValue('OBS-005')
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        await expect(sort).toHaveAttribute('aria-sort', 'descending')
        for (const filter of ['Division: East Hills', 'Disease: Blister blight', 'Field worker: Hiruni Nadeesha', 'Source: Independent', 'Captured: All dates']) {
          await expect(page.getByRole('combobox', { name: filter })).toBeVisible()
        }
        await expect(observationIds(page)).toHaveText(['OBS-005'])
      }
      await page.reload()
      await expectContext()
      await row.press('Enter')
      await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
      const detailsUrl = page.url()
      await page.goBack()
      await expectContext()
      await page.goForward()
      await expect(page).toHaveURL(detailsUrl)

      await page.getByRole('link', { name: 'Compare Versions' }).click()
      const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
      await expect(breadcrumbs.getByRole('link', { name: 'Observation Review' })).toHaveAttribute('href', new URL(queueUrl).pathname + new URL(queueUrl).search)
      await page.getByRole('link', { name: 'Back to observation', exact: true }).click()
      await expect(page).toHaveURL(detailsUrl)
      await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
      await expectContext()

      await row.press('Enter')
      const evidenceLink = page.getByRole('link', { name: 'Open evidence viewer' })
      const queueSearch = new URL(queueUrl).search
      const evidencePath = `${queuePath}/observations/OBS-005/evidence${queueSearch}&revision=OBSR-005-2`
      await expect(evidenceLink).toHaveAttribute('href', evidencePath)
      await evidenceLink.click()
      await expect(page).toHaveURL(appURL(evidencePath))
      await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
      await page.reload()
      await expect(page).toHaveURL(appURL(evidencePath))
      await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
      const evidenceBack = page.getByRole('link', { name: 'Back to observation review', exact: true })
      await expect(evidenceBack).toHaveAttribute('href', `${queuePath}/observations/OBS-005${queueSearch}`)
      await evidenceBack.click()
      await expect(page).toHaveURL(detailsUrl)
      await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
      await expectContext()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      await page.getByRole('button', { name: 'Reset filters' }).click()
      await page.reload()
      await expect(search).toHaveValue('')
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await expect(sort).toHaveAttribute('aria-sort', 'descending')
      await expect(page.getByRole('button', { name: 'Reset filters' })).toBeDisabled()
      expect(await storage()).toEqual(before)
      expect(requests).toEqual([])
    })
  }

  for (const destination of [
    { label: 'Compare Versions', suffix: '/compare', heading: 'Compare Versions · OBS-005' },
    { label: 'Open evidence viewer', suffix: '/evidence', heading: 'Revision 2 · OBSR-005-2' },
  ]) {
    test(`returns from a historical ${destination.suffix.slice(1)} breadcrumb after repeated resets`, async ({ page, context }) => {
      const historical = '?status=resubmitted&q=OBS-005&sort=observation&direction=descending'
      const resetQuery = '?status=resubmitted&sort=observation&direction=descending'
      const details = `${queuePath}/observations/OBS-005`
      const destinationUrl = appURL(`${details}${destination.suffix}${historical}${destination.suffix === '/evidence' ? '&revision=OBSR-005-2' : ''}`)
      const search = page.getByRole('searchbox', { name: 'Search observations' })
      const reset = page.getByRole('button', { name: 'Reset filters' })
      const queueBreadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Observation Review' })
      await page.goto(appURL(queuePath + historical))
      await page.getByRole('link', { name: 'OBS-005', exact: true }).click()
      await page.getByRole('link', { name: destination.label }).click()
      await expect(page).toHaveURL(destinationUrl)
      await expect(page.getByRole('heading', { name: destination.heading })).toBeVisible()

      // An independently opened URL carries only the historical, shareable search.
      const independent = await context.newPage()
      await independent.goto(destinationUrl)
      await expect(independent.getByRole('heading', { name: destination.heading })).toBeVisible()
      await independent.reload()
      await expect(independent.getByRole('heading', { name: destination.heading })).toBeVisible()

      await page.goBack()
      await expect(page).toHaveURL(appURL(details + historical))
      await page.goBack()
      await expect(search).toHaveValue('OBS-005')
      await reset.click()
      await expect(page).toHaveURL(appURL(queuePath + resetQuery))
      await search.fill('OBS-005')
      await expect(page).toHaveURL(appURL(queuePath + historical))
      await reset.click()
      await expect(page).toHaveURL(appURL(queuePath + resetQuery))
      await page.goForward()
      await expect(page).toHaveURL(appURL(details + historical))
      await page.goForward()
      await expect(page).toHaveURL(destinationUrl)
      await queueBreadcrumb.click()
      await expect(page).toHaveURL(appURL(queuePath + resetQuery))
      await expect(search).toHaveValue('')
      await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
      await expect(page.getByRole('columnheader', { name: 'Observation', exact: true })).toHaveAttribute('aria-sort', 'descending')
      await expect(observationIds(page)).toHaveText(['OBS-005'])

      await independent.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Observation Review' }).click()
      await expect(independent).toHaveURL(appURL(queuePath + historical))
      await expect(independent.getByRole('searchbox', { name: 'Search observations' })).toHaveValue('OBS-005')
      await independent.close()
    })
  }

  test('keeps queue context separate from observation scope and strict evidence revision selection', async ({ page }) => {
    const query = '?status=resubmitted&q=OBS-005&division=DIV-005&returnTo=https%3A%2F%2Fexample.test'
    const viewerPath = `${queuePath}/observations/OBS-005/evidence`
    const unavailable = page.getByRole('heading', { name: 'Evidence viewer unavailable in this preview' })
    const pinned = page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })
    await page.goto(appURL(viewerPath + query + '&revision=OBSR-005-2'))
    await expect(pinned).toBeVisible()

    for (const revision of ['%FF', '%ZZ', 'OBSR-014-1', 'OBSR-005-2&%72evision=OBSR-005-2']) {
      await page.goto(appURL(viewerPath + query + '&revision=' + revision))
      await expect(unavailable).toBeVisible()
      await expect(pinned).toHaveCount(0)
    }
    await page.goto(appURL(viewerPath.replace('OBS-005', 'OBS-999') + query + '&revision=OBSR-005-2'))
    await expect(unavailable).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to observation review' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
    await expect(page).toHaveURL(appURL(`${queuePath}?status=resubmitted&q=OBS-005&division=DIV-005`))
    await expect(observationIds(page)).toHaveText(['OBS-005'])
  })

  for (const { scenario, fixtureEdit } of [
    { scenario: 'a mismatched estate and division', fixtureEdit: 'dashboardWorkspace.divisions.find(({ id }) => id === original.division.id).estateId = "EST-OTHER";' },
    { scenario: 'a duplicate observation', fixtureEdit: 'dashboardWorkspace.observations.push({ ...original });' },
  ]) {
    test(`withholds pinned evidence for ${scenario} even with valid queue context`, async ({ page }) => {
      await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
        const response = await route.fetch()
        await route.fulfill({ response, body: `${await response.text()}
          const original = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-005');
          ${fixtureEdit}` })
      })
      const query = '?status=resubmitted&q=OBS-005&division=DIV-005'
      await page.goto(appURL(`${queuePath}/observations/OBS-005/evidence${query}&revision=OBSR-005-2`))
      await expect(page.getByRole('heading', { name: 'Evidence viewer unavailable in this preview' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Back to observation review' })).toHaveCount(0)
      await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
      await expect(page).toHaveURL(appURL(queuePath + query))
      await expect(page.getByRole('searchbox', { name: 'Search observations' })).toHaveValue('OBS-005')
    })
  }

  test('restores the same rows on page two of a scoped fixture queue', async ({ page }) => {
    await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: `${await response.text()}
        const source = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-013');
        dashboardWorkspace.observations.push(...Array.from({length: 14}, (_, i) => ({ ...source, id: 'OBS-' + (101 + i) })));` })
    })
    await page.goto(appURL(`${queuePath}?status=submitted`))
    const sort = page.getByRole('columnheader', { name: 'Observation', exact: true })
    await sort.getByRole('button', { name: 'Observation' }).click()
    const pagination = page.getByRole('navigation', { name: 'Pagination' })
    await pagination.getByRole('button', { name: 'Page 2' }).click()
    const pageTwo = appURL(`${queuePath}?status=submitted&sort=observation&direction=ascending&page=2`)
    const rows = ['OBS-113', 'OBS-114']
    await expect(page).toHaveURL(pageTwo)
    await expect(observationIds(page)).toHaveText(rows)
    await page.getByRole('link', { name: 'OBS-114', exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: 'Observation Review · OBS-114' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Observation Review · OBS-114' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to Queue', exact: true }).click()
    await expect(page).toHaveURL(pageTwo)
    await expect(sort).toHaveAttribute('aria-sort', 'ascending')
    await expect(pagination.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(observationIds(page)).toHaveText(rows)
    await selectFilter(page, 'Division', 'All', 'Riverbank')
    await expect(pagination.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page')
  })

  test('filters by source and division independently and together, then resets to all observations', async ({ page }) => {
    await page.goto(appURL(queuePath))

    await selectFilter(page, 'Source', 'All', 'Task-linked')
    await expect(observationIds(page)).toHaveText(['OBS-014', 'OBS-024'])

    await selectFilter(page, 'Division', 'All', 'East Hills')
    await expect(observationIds(page)).toHaveText(['OBS-014'])

    await selectFilter(page, 'Source', 'Task-linked', 'All')
    await expect(observationIds(page)).toHaveText(['OBS-005', 'OBS-014', 'OBS-023', 'OBS-032', 'OBS-041'])

    await selectFilter(page, 'Source', 'All', 'Task-linked')
    const reset = page.getByRole('button', { name: 'Reset filters' })
    await reset.click()
    await expect(page.getByRole('combobox', { name: 'Division: All', exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Source: All', exact: true })).toBeVisible()
    await expect(observationIds(page)).toHaveCount(15)
    await expect(reset).toBeDisabled()
  })

  test('opens Details from the observation ID and reaches comparison while preserving the queue status', async ({ page }) => {
    await page.goto(appURL(queuePath))

    await page.getByRole('tab', { name: /^Resubmitted\s*1$/ }).click()
    const resubmittedURL = appURL(`${queuePath}?status=resubmitted`)
    await expect(page).toHaveURL(resubmittedURL)
    await expect(observationIds(page)).toHaveText(['OBS-005'])
    await expect(page.getByText('Select an observation ID to view its read-only details.')).toBeVisible()
    const table = page.getByRole('table', { name: queueTableName })
    await expect(table.getByRole('columnheader')).toHaveCount(4)
    for (const name of ['Observation', 'Division', 'Field worker', 'Review status']) {
      await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible()
    }
    const row = table.getByRole('row', { name: /OBS-005/ })
    await expect(row).not.toHaveAttribute('tabindex')
    await expect(row.getByRole('link')).toHaveCount(1)
    await expect(row.getByRole('button')).toHaveCount(0)
    const observation = row.getByRole('link', { name: 'OBS-005', exact: true })
    await expect(observation).toHaveAttribute('href', `${queuePath}/observations/OBS-005?status=resubmitted`)
    await observation.click()
    await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
    await page.getByRole('link', { name: 'Compare Versions' }).click()
    await expect(page).toHaveURL(appURL(`${queuePath}/observations/OBS-005/compare?status=resubmitted`))
    await expect(page.getByRole('heading', { name: 'Compare Versions · OBS-005' })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Observation Review · OBS-005' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(resubmittedURL)
    await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
  })

  for (const { width, height, mobile } of [
    { width: 1440, height: 900, mobile: false },
    { width: 390, height: 844, mobile: true },
  ]) {
    test(`keeps queue controls and table content reachable at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto(appURL(queuePath))
      await expect(page.getByRole('heading', { name: 'Observation Review', exact: true })).toBeInViewport()
      await expect(page.getByRole('tab', { name: /^All\s*15$/, selected: true })).toBeInViewport()
      await page.evaluate(() => document.fonts.ready)

      const search = page.getByRole('searchbox', { name: 'Search observations' })
      await search.fill('OBS-005')
      await expect(observationIds(page)).toHaveText(['OBS-005'])
      await selectFilter(page, 'Division', 'All', 'West Terrace')
      await expect(page.getByRole('heading', { name: 'No observations match these filters' })).toBeVisible()
      await page.getByRole('button', { name: 'Reset filters' }).click()
      await expect(observationIds(page)).toHaveCount(15)

      const tabs = page.getByRole('tablist', { name: 'Review status' })
      const resubmitted = tabs.getByRole('tab', { name: /^Resubmitted\s*1$/ })
      await resubmitted.click()
      await expect(resubmitted).toBeInViewport()
      await expect(resubmitted).toHaveAttribute('aria-selected', 'true')
      const scrollArea = page.getByRole('region', { name: `${queueTableName} scroll area` })
      const observation = scrollArea.getByRole('link', { name: 'OBS-005', exact: true })
      await observation.scrollIntoViewIfNeeded()
      await expect(observation).toBeInViewport()
      await expect(observation).toBeEnabled()
      const status = scrollArea.getByRole('cell', { name: 'Resubmitted', exact: true })
      await status.scrollIntoViewIfNeeded()
      await expect(status).toBeInViewport()

      if (mobile) {
        await expect.poll(() => tabs.evaluate((element) => element.scrollLeft), { message: 'Status tab strip scrolls horizontally' }).toBeGreaterThan(0)
        const hasOverflow = await scrollArea.evaluate((element) => element.scrollWidth > element.clientWidth)
        if (hasOverflow) {
          await expect.poll(() => scrollArea.evaluate((element) => element.scrollLeft), { message: 'Table scroll area reveals the rightmost status' }).toBeGreaterThan(0)
        }
      }
      const pageWidth = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))
      expect(pageWidth, 'Page width with the Resubmitted observation displayed').toBeLessThanOrEqual(width)
    })
  }
})
