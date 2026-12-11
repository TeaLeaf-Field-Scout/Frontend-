import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)
const queuePath = '/dev/reviews'
const dashboardPath = '/dev/reviews/dashboard'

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

  test('shows OBS-005 on Resubmitted with unavailable actions and no detail links', async ({ page }) => {
    await page.goto(appURL(queuePath))

    await page.getByRole('tab', { name: /^Resubmitted\s*1$/ }).click()
    const resubmittedURL = appURL(`${queuePath}?status=resubmitted`)
    await expect(page).toHaveURL(resubmittedURL)
    await expect(observationIds(page)).toHaveText(['OBS-005'])
    await expect(page.getByText('Observation details and review actions are unavailable in this development preview.', { exact: true })).toBeVisible()
    const table = page.getByRole('table', { name: queueTableName })
    await expect(table.getByRole('button', { name: 'Compare OBS-005' })).toBeDisabled()
    await expect(table.getByRole('button', { name: 'Review OBS-005' })).toBeDisabled()
    await expect(table.getByRole('link')).toHaveCount(0)

    await table.getByRole('cell', { name: 'OBS-005', exact: true }).click()
    await expect(page).toHaveURL(resubmittedURL)
    await page.getByRole('tab', { name: /^All\s*15$/ }).click()
    await expect(observationIds(page)).toHaveCount(15)
    await expect(table.getByRole('link')).toHaveCount(0)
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
      const observation = scrollArea.getByRole('cell', { name: 'OBS-005', exact: true })
      await observation.scrollIntoViewIfNeeded()
      await expect(observation).toBeInViewport()
      for (const name of ['Compare OBS-005', 'Review OBS-005']) {
        const action = scrollArea.getByRole('button', { name, exact: true })
        await action.scrollIntoViewIfNeeded()
        await expect(action).toBeInViewport()
        await expect(action).toBeDisabled()
      }

      if (mobile) {
        await expect.poll(() => tabs.evaluate((element) => element.scrollLeft), { message: 'Status tab strip scrolls horizontally' }).toBeGreaterThan(0)
        await expect.poll(() => scrollArea.evaluate((element) => element.scrollLeft), { message: 'Table scroll area reveals the rightmost actions' }).toBeGreaterThan(0)
      }
      const pageWidth = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))
      expect(pageWidth, 'Page width with the Resubmitted actions displayed').toBeLessThanOrEqual(width)
    })
  }
})
