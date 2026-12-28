import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const history = '/dev/reviews/history'
const dashboard = '/dev/reviews/dashboard'

for (const width of [1440, 390]) {
  test(`reads Decision History and opens the recorded observation by keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const requests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        requests.push(`${request.method()} ${request.url()}`)
      }
    })
    const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))

    await page.goto(appURL(history))
    const heading = page.getByRole('heading', { name: 'Decision History', exact: true })
    await expect(heading).toBeVisible()
    const before = await storage()
    await page.reload()
    await expect(page).toHaveURL(appURL(history))
    await expect(heading).toBeVisible()

    const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Decision History'])
    await expect(breadcrumbs.getByText('Decision History', { exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(breadcrumbs.getByRole('link', { name: 'Review' })).toHaveAttribute('href', dashboard)
    if (width === 390) {
      await page.getByRole('button', { name: 'Open navigation' }).click()
      const drawer = page.getByRole('dialog', { name: 'Navigation' })
      await expect(drawer.getByRole('link', { name: 'Decision History' })).toHaveAttribute('aria-current', 'page')
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
    } else {
      const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
      await expect(sidebar.getByRole('link', { name: 'Decision History' })).toHaveAttribute('aria-current', 'page')
    }

    const table = page.getByRole('table', { name: 'Observation History' })
    await expect(page.getByRole('main').getByRole('table')).toHaveCount(2)
    await expect(page.getByRole('table', { name: 'Completed assignments' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Archived observations', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'View Assignment History' })).toHaveCount(0)
    await expect(table.getByRole('columnheader')).toHaveText(['Observation', 'Division / estate', 'Recorded event', 'Date'])
    await expect(table.getByRole('row')).toHaveCount(11)
    const row = table.getByRole('row', { name: /OBS-005/ })
    await expect(row.getByText('Correction requested', { exact: true })).toBeVisible()
    await expect(table.getByText(/Resubmitted|Retake clearer image|QUA-002/)).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 390) {
      const scrollArea = page.getByRole('region', { name: 'Observation History scroll area' })
      await scrollArea.focus()
      await expect(scrollArea).toBeFocused()
      await expect(scrollArea).toBeInViewport()
      expect(await scrollArea.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
      const timestamp = table.getByText('07 Oct 2026 · 13:00', { exact: true })
      expect(await timestamp.evaluate((node) => getComputedStyle(node).whiteSpace)).toBe('nowrap')
    }
    const observation = row.getByRole('link', { name: 'OBS-005' })
    await observation.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL('/dev/reviews/observations/OBS-005'))
    await expect(page.getByRole('heading', { name: /Observation Review.*OBS-005/ })).toBeVisible()
    await page.goBack()
    await expect(heading).toBeVisible()
    await page.getByRole('link', { name: 'Back to Dashboard' }).click()
    await expect(page).toHaveURL(appURL(dashboard))
    if (width === 390) await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('link', { name: 'Decision History', exact: true }).click()
    await expect(heading).toBeVisible()
    expect(await storage()).toEqual(before)
    expect(requests).toEqual([])
  })
}

for (const width of [1440, 390]) {
  test(`finds an archived observation without a decision from the queue at ${width}px`, async ({ page }) => {
    const archivedOnly = width === 390
    const id = archivedOnly ? 'OBS/032' : 'OBS-032'
    const archivedAt = archivedOnly ? '2026-02-30' : '2026-10-20T09:00:00+05:30'
    await page.setViewportSize({ width, height: 900 })
    await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()) + `
        const original = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-032');
        const archived = { ...original, id: ${JSON.stringify(id)}, archivedAt: ${JSON.stringify(archivedAt)} };
        const outside = { ...archived, id: 'OBS-OUTSIDE', estate: { id: 'EST-UNKNOWN', name: 'Outside' } };
        const active = dashboardWorkspace.observations.filter(({ id }) => id !== 'OBS-032');
        dashboardWorkspace.observations = [archived, outside, ...(${!archivedOnly} ? active : [])];
        dashboardWorkspace.decisions = dashboardWorkspace.decisions.filter(({ targetId }) => targetId !== 'OBS-032');
      ` })
    })
    const requests: string[] = []
    const pageErrors: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        requests.push(`${request.method()} ${request.url()}`)
      }
    })
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    const queueUrl = appURL('/dev/reviews?status=verified&q=OBS&sort=observation&direction=descending')
    await page.goto(queueUrl)
    const archiveLink = page.getByRole('link', { name: '1 in Observation History' })
    await expect(archiveLink).toBeVisible()
    const before = await storage()
    const activeQueue = page.getByRole('table', { name: 'Observations awaiting or completed review' })
    await expect(activeQueue.getByText(id, { exact: true })).toHaveCount(0)
    if (archivedOnly) await expect(page.getByText('No observations available in your current workspace')).toBeVisible()
    await archiveLink.focus()
    await expect(archiveLink).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(history))

    const observations = page.getByRole('table', { name: 'Observation History', exact: true })
    const archive = observations.getByRole('row').filter({ has: page.getByText('Archived observation', { exact: true }) })
    const archivedLink = archive.getByRole('link', { name: id, exact: true })
    await expect(page.getByRole('main').getByRole('table')).toHaveCount(2)
    await expect(archive).toHaveCount(1)
    await expect(observations.getByRole('row')).toHaveCount(archivedOnly ? 2 : 11)
    await expect(observations.getByText('OBS-OUTSIDE')).toHaveCount(0)
    await expect(archive.getByText(archivedOnly ? 'Not recorded' : '20 Oct 2026 · 09:00')).toBeVisible()
    expect(await archive.getByText(archivedOnly ? 'Not recorded' : '20 Oct 2026 · 09:00').evaluate((node) => getComputedStyle(node).whiteSpace)).toBe('nowrap')
    await expect(observations.getByRole('link', { name: id, exact: true })).toHaveCount(1)
    await page.reload()
    await expect(archivedLink).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.goBack()
    await expect(page).toHaveURL(queueUrl)
    await expect(page.getByRole('searchbox', { name: 'Search observations' })).toHaveValue('OBS')
    await page.goForward()
    await expect(archivedLink).toBeVisible()

    await archivedLink.focus()
    await expect(archivedLink).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(`/dev/reviews/observations/${encodeURIComponent(id)}`))
    await expect(page.getByRole('heading', { name: `Observation Review · ${id}` })).toBeVisible()
    await expect(page.getByText('Archived observation', { exact: true })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Submitted revisions' })).toBeVisible()
    const archiveBreadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(archiveBreadcrumb.getByRole('listitem')).toHaveText(['Review', 'Decision History', id])
    await expect(archiveBreadcrumb.getByRole('link', { name: 'Decision History', exact: true })).toHaveAttribute('href', history)
    await page.getByRole('link', { name: 'Back to History' }).click()
    await expect(archivedLink).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('link', { name: 'Back to History' })).toBeVisible()
    expect(await storage()).toEqual(before)
    expect(requests).toEqual([])
    expect(pageErrors).toEqual([])
  })
}

test('preserves archived observation History breadcrumbs through Comparison and Evidence', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const id = 'OBS-005'
  const details = '/dev/reviews/observations/OBS-005'
  const compare = `${details}/compare`
  const evidence = `${details}/evidence?revision=OBSR-005-2`
  await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + `
      const archived = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-005');
      archived.archivedAt = '2026-10-20T09:00:00+05:30';
      dashboardWorkspace.decisions = dashboardWorkspace.decisions.filter(({ targetId }) => targetId !== archived.id);
    ` })
  })

  const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  const historyParent = breadcrumbs.getByRole('link', { name: 'Decision History', exact: true })
  const observations = page.getByRole('table', { name: 'Observation History', exact: true })
  const archive = observations.getByRole('row').filter({ has: page.getByText('Archived observation', { exact: true }) })
  const fromHistory = page.getByRole('link', { name: 'Back to History', exact: true })
  const compareLink = page.getByRole('link', { name: 'Compare Versions', exact: true })
  const evidenceLink = page.getByRole('link', { name: 'Open evidence viewer', exact: true })

  await page.goto(appURL(history))
  await expect(observations.getByRole('link', { name: id, exact: true })).toHaveCount(1)
  await archive.getByRole('link', { name: id, exact: true }).click()
  await expect(fromHistory).toBeVisible()
  await compareLink.click()
  await expect(page).toHaveURL(appURL(compare))
  await page.getByRole('link', { name: 'Back to observation', exact: true }).click()
  await expect(fromHistory).toBeVisible()

  await compareLink.click()
  await expect(page).toHaveURL(appURL(compare))
  await breadcrumbs.getByRole('link', { name: id, exact: true }).press('Enter')
  await expect(page).toHaveURL(appURL(details))
  await expect(fromHistory).toBeVisible()

  await compareLink.click()
  await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Decision History', id, 'Compare Versions'])
  await expect(historyParent).toHaveAttribute('href', history)
  await historyParent.click()
  await expect(page).toHaveURL(appURL(history))
  await page.goBack()
  await expect(historyParent).toHaveAttribute('href', history)
  await page.reload()
  await expect(historyParent).toHaveAttribute('href', history)
  await breadcrumbs.getByRole('link', { name: id, exact: true }).click()
  await expect(fromHistory).toBeVisible()

  await evidenceLink.click()
  await expect(page).toHaveURL(appURL(evidence))
  await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Decision History', 'Evidence Viewer'])
  await expect(historyParent).toHaveAttribute('href', history)
  await expect(page.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to observation review', exact: true }).click()
  await expect(fromHistory).toBeVisible()
  await evidenceLink.click()
  await expect(page).toHaveURL(appURL(evidence))
  await expect(page.getByText('Observation Evidence Viewer', { exact: true })).toBeFocused()
  await historyParent.focus()
  await expect(historyParent).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(appURL(history))
  await page.goBack()
  await expect(page).toHaveURL(appURL(evidence))
  await page.goForward()
  await expect(page).toHaveURL(appURL(history))

  // A new URL entry has its own origin. Query strings and unsupported state cannot supply one.
  const queueFallback = '/dev/reviews?status=resubmitted'
  await page.goto(appURL(details + '?status=resubmitted&origin=observation-history&returnTo=https%3A%2F%2Fexample.invalid'))
  const queueParent = breadcrumbs.getByRole('link', { name: 'Observation Review', exact: true })
  await expect(queueParent).toHaveAttribute('href', queueFallback)
  await expect(page.getByRole('link', { name: 'Back to Queue', exact: true })).toHaveAttribute('href', queueFallback)
  await page.evaluate(() => {
    window.history.replaceState({ ...window.history.state, usr: { observationQueueEntry: '../history', returnTo: 'https://example.invalid' } }, '')
  })
  await page.reload()
  await expect(queueParent).toHaveAttribute('href', queueFallback)
  await expect(fromHistory).toHaveCount(0)
})

for (const width of [320, 1280]) {
  test('FM-B02 ordinary History return through comparison and evidence at ' + width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(history))
    const ordinary = page.getByRole('table', { name: 'Observation History' }).getByRole('link', { name: 'OBS-005', exact: true })
    await ordinary.focus()
    await expect(ordinary).toBeFocused()
    await page.keyboard.press('Enter')
    const back = page.getByRole('link', { name: 'Back to History' })
    await expect(back).toHaveAttribute('href', history)
    const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(breadcrumbs.getByRole('link', { name: 'Decision History' })).toHaveAttribute('href', history)
    await page.getByRole('link', { name: 'Compare Versions' }).click()
    await expect(breadcrumbs.getByRole('link', { name: 'Decision History' })).toHaveAttribute('href', history)
    await page.getByRole('link', { name: 'Back to observation', exact: true }).click()
    await expect(back).toBeVisible()
    await page.getByRole('link', { name: 'Open evidence viewer' }).click()
    await expect(breadcrumbs.getByRole('link', { name: 'Decision History' })).toHaveAttribute('href', history)
    await page.getByRole('link', { name: 'Back to observation review' }).click()
    await expect(back).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath('history-return.png'), fullPage: true })
    await back.click()
    await expect(page).toHaveURL(appURL(history))
    await page.goBack()
    await expect(back).toBeVisible()
    await page.reload()
    await expect(back).toBeVisible()
  })
}
