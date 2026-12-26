import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const operational = '/dev/reviews/division-quarantine'
const dashboard = '/dev/reviews/dashboard'
const fixtureModule = '/src/features/review/testing/dashboardWorkspace.ts'
const estate = { id: 'EST-TEST-FIRST', name: 'River View Tea Estate' }
const secondEstate = { id: 'EST-TEST-SECOND', name: 'Highland View Tea Estate' }
const division = { id: 'DIV-TEST', name: 'Riverbank', estateId: estate.id, operationalStatus: 'normal' }
const active = {
  id: 'DQ-E2E-ACTIVE-LONG-RECORDED-IDENTIFIER-012345678901234567890123456789', estate, division, observationId: 'OBS-TEST', caseId: null, referralId: null,
  disease: null, severity: null, reason: 'Test-local reason', policy: 'Restricted Operations', status: 'Active',
  release: null, operationalStatus: 'restricted', initiatedBy: 'Test actor', initiatedAt: '2026-10-12T06:00:00Z',
  assignments: [], history: [], diagnosis: null,
}
const released = {
  ...active, id: 'DQ-E2E-RELEASED', estate: secondEstate, status: 'Released', operationalStatus: 'normal',
  initiatedAt: '2026-10-12T10:00:00+05:30', release: { at: '2026-10-13', by: 'Test actor', reason: 'Test-local release' },
}
const populated = {
  estates: [estate, secondEstate],
  divisions: [{ ...division, operationalStatus: 'restricted' }, { ...division, estateId: secondEstate.id }],
  divisionQuarantines: [released, active],
}

for (const width of [1440, 390]) {
  test(`opens the operational overview as the primary Quarantine page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const requests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        requests.push(`${request.method()} ${request.url()}`)
      }
    })
    const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    const main = page.getByRole('main')
    const heading = main.getByRole('heading', { name: 'Division Operational Quarantine', exact: true })

    const storageBaseline = appURL('/storage-baseline')
    await page.route(storageBaseline, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await page.goto(storageBaseline)
    const before = await storage()
    await page.goto(appURL(operational))
    await expect(heading).toBeVisible()
    await expect(main.getByText('No division quarantine records available')).toBeVisible()
    expect(await storage()).toEqual(before)
    await page.reload()
    await expect(page).toHaveURL(appURL(operational))
    await expect(heading).toBeVisible()

    const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Division Operational Quarantine'])
    await expect(breadcrumbs.getByText('Division Operational Quarantine')).toHaveAttribute('aria-current', 'page')
    if (width === 390) await page.getByRole('button', { name: 'Open navigation' }).click()
    const sidebar = width === 390 ? page.getByRole('dialog', { name: 'Navigation' }) : page.getByRole('navigation', { name: 'Main', exact: true })
    const quarantine = sidebar.getByRole('link', { name: 'Quarantine', exact: true })
    await expect(sidebar.getByRole('link', { name: /quarantine/i })).toHaveCount(1)
    await expect(quarantine).toHaveAttribute('href', operational)
    await expect(quarantine).toHaveAttribute('aria-current', 'page')
    if (width === 390) {
      await page.keyboard.press('Escape')
      await expect(sidebar).toBeHidden()
    }

    const status = main.getByRole('table', { name: 'Division operational status' })
    await expect(status.getByText('Normal Operations', { exact: true })).toHaveCount(3)
    await expect(main.getByText('No division quarantine records available')).toBeVisible()
    await expect(main.getByRole('table', { name: 'Quarantined offline items' })).toHaveCount(0)
    await expect(main.getByRole('region', { name: 'Released pending ingest' })).toHaveCount(0)
    await expect(main.getByText(/QUA-002|Released pending ingest/)).toHaveCount(0)
    const refresh = main.getByRole('button', { name: 'Refresh', exact: true })
    await expect(main.getByRole('button')).toHaveCount(1)
    await expect(refresh).toBeEnabled()
    await refresh.press('Enter')
    await expect(main.getByText('No division quarantine records available')).toBeVisible()
    await expect(refresh).toBeEnabled()
    expect(await storage()).toEqual(before)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 390) {
      const scrollArea = main.getByRole('region', { name: 'Division operational status scroll area' })
      await scrollArea.focus()
      await expect(scrollArea).toBeFocused()
    }
    const back = main.getByRole('link', { name: 'Back to Dashboard' })
    await back.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(dashboard))
    if (width === 390) await page.getByRole('button', { name: 'Open navigation' }).click()
    await quarantine.click()
    await expect(page).toHaveURL(appURL(operational))
    await expect(heading).toBeVisible()
    await expect(main.getByText('Development Preview — Fixture Data', { exact: true })).toBeVisible()
    if (width === 390) await expect(sidebar).toBeHidden()
    await expect(main.getByRole('heading', { name: 'Ingestion Quarantine Queue' })).toHaveCount(0)
    expect(await storage()).toEqual(before)
    expect(requests).toEqual([])
  })

  test(`reads populated operational rows and rereads the workspace by keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    // Replace fixture data only inside this test browser. The actual preview layout, port and query still run.
    await page.route(`**${fixtureModule}*`, async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: `${await response.text()}
        Object.assign(dashboardWorkspace, ${JSON.stringify(populated)});
        export function setRecords(records) {
          if (records === null) {
            dashboardWorkspace.failRead = () => {};
          } else {
            delete dashboardWorkspace.failRead;
            dashboardWorkspace.divisionQuarantines = records;
          }
        }` })
    })
    const setRecords = (records: typeof populated.divisionQuarantines | null) => page.evaluate(
      async ({ url, records }) => (await import(url)).setRecords(records),
      { url: appURL(fixtureModule), records },
    )
    const requests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr', 'document'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        requests.push(`${request.method()} ${request.url()}`)
      }
    })

    await page.goto(appURL(operational))
    const main = page.getByRole('main')
    const table = main.getByRole('table', { name: 'Recorded division quarantines' })
    const activeRow = table.getByRole('row', { name: /DQ-E2E-ACTIVE/ })
    const releasedRow = table.getByRole('row', { name: /DQ-E2E-RELEASED/ })
    await expect(activeRow.getByRole('cell')).toHaveText([
      active.id, `${division.name} (${division.id})`, `${estate.name} (${estate.id})`, 'Active', '12 Oct 2026 · 11:30', 'Not recorded',
    ])
    await expect(releasedRow.getByRole('cell')).toHaveText([
      released.id, `${division.name} (${division.id})`, `${secondEstate.name} (${secondEstate.id})`, 'Released', '12 Oct 2026 · 10:00', '13 Oct 2026',
    ])
    await expect(table.getByRole('row').nth(1)).toContainText(active.id)
    const idCell = activeRow.getByRole('cell').first()
    expect(await idCell.evaluate((cell) => cell.scrollWidth <= cell.clientWidth)).toBe(true)
    await expect(main.getByText('Restricted Operations', { exact: true })).toBeVisible()
    await expect(main.getByRole('button')).toHaveCount(1)
    const scrollArea = main.getByRole('region', { name: 'Recorded division quarantines scroll area' })
    await scrollArea.focus()
    await expect(scrollArea).toBeFocused()
    if (width === 390) {
      expect(await scrollArea.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => scrollArea.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const refresh = main.getByRole('button', { name: 'Refresh', exact: true })
    await setRecords([released])
    await expect(activeRow).toBeVisible()
    await refresh.press('Enter')
    await expect(activeRow).toHaveCount(0)
    await expect(releasedRow).toBeVisible()
    await setRecords(null)
    await refresh.press('Enter')
    const retry = main.getByRole('alert').getByRole('button', { name: 'Try again' })
    await expect(retry).toBeVisible()
    await setRecords(populated.divisionQuarantines)
    await retry.press('Enter')
    await expect(activeRow).toBeVisible()
    await expect(refresh).toBeEnabled()
    expect(requests).toEqual([`GET ${appURL(operational)}`])
  })
}

for (const width of [320, 375, 768, 1024, 1280]) {
  test('FM-B02 reaches both separate quarantine surfaces at ' + width + 'px with no ingestion records', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await page.route('**' + fixtureModule + '*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()) + '\ndashboardWorkspace.quarantine = []; dashboardWorkspace.divisionQuarantines = [];' })
    })
    await page.goto(appURL(operational))
    await expect(page.getByText('No division quarantine records available')).toBeVisible()
    const emptyTitle = page.getByRole('heading', { name: 'No division quarantine records available' })
    const recordScrollArea = page.getByRole('region', { name: 'Recorded division quarantines scroll area' })
    const titleBounds = await emptyTitle.boundingBox()
    const scrollBounds = await recordScrollArea.boundingBox()
    expect(titleBounds && scrollBounds && titleBounds.x >= scrollBounds.x && titleBounds.x + titleBounds.width <= scrollBounds.x + scrollBounds.width).toBe(true)
    await expect(page.getByRole('region', { name: 'Released pending ingest' })).toHaveCount(0)
    const ingestion = page.getByRole('link', { name: 'Ingestion quarantine', exact: true })
    await ingestion.focus()
    await expect(ingestion).toBeFocused()
    await expect(ingestion).toHaveCSS('box-shadow', /rgba?\(/)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath('operational.png'), fullPage: true })
    await page.keyboard.press('Enter')
    await expect(page.getByText('No quarantined items in your scope')).toBeVisible()
    await expect(page.getByRole('table', { name: 'Division operational status' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath('ingestion.png'), fullPage: true })
    await page.reload()
    await page.getByRole('link', { name: 'Operational quarantine', exact: true }).press('Enter')
    await expect(page).toHaveURL(appURL(operational))
    await page.goBack()
    await expect(page.getByText('No quarantined items in your scope')).toBeVisible()
  })
}
