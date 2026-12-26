import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const dashboard = '/dev/reviews/dashboard'
const queue = '/dev/reviews/quarantine'

test('opens the ingestion queue from Dashboard attention, with matching count and breadcrumbs', async ({ page }) => {
  await page.goto(appURL(dashboard))
  const attention = page.getByRole('link', { name: /QUA-002 released, pending ingest/ })
  await expect(attention).toHaveCount(1)
  await expect(attention).toHaveAttribute('href', queue)
  await attention.click()
  await expect(page).toHaveURL(appURL(queue))
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const link = sidebar.getByRole('link', { name: 'Quarantine', exact: true })
  await expect(link).toHaveClass(/active/)
  await expect(link).not.toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Ingestion Quarantine Queue' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Released pending ingest' }).getByText('1', { exact: true })).toBeVisible()
  const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumbs.getByText('Ingestion Quarantine Queue')).toHaveAttribute('aria-current', 'page')
  await breadcrumbs.getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(appURL(dashboard))
})

for (const width of [1440, 390]) {
  test(`refreshes scoped records by keyboard without persistence or API traffic at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const unexpectedRequests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        unexpectedRequests.push(`${request.method()} ${request.url()}`)
      }
    })
    const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    await page.goto(appURL(queue))
    const table = page.getByRole('table', { name: 'Quarantined offline items' })
    await expect(table.getByText('QUA-002', { exact: true })).toBeVisible()
    const before = await storage()
    await page.reload()
    await expect(table.getByRole('columnheader')).toHaveText(['Record', 'Division', 'Quarantined', 'State'])
    await expect(table.getByText('Demo offline scope mismatch')).toHaveCount(0)
    const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
    await refresh.focus()
    await page.keyboard.press('Enter')
    await expect(table.getByText('Released pending ingest', { exact: true })).toBeVisible()
    await expect(table.getByRole('link')).toHaveCount(1)
    await expect(page.getByRole('button', { name: /release|reject|retry ingest|decide|restore/i })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 390) {
      const scrollArea = page.getByRole('region', { name: 'Quarantined offline items scroll area' })
      await scrollArea.focus()
      await expect(scrollArea).toBeFocused()
      await expect(scrollArea).toBeInViewport()
    }
    const record = table.getByRole('link', { name: 'QUA-002' })
    await record.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(`${queue}/QUA-002`))
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Quarantine Record QUA-002' })).toBeVisible()
    for (const text of ['QDEVOBS-002', 'Riverbend Tea Estate', 'Demo offline scope mismatch', 'QDEC-002', 'Ingest receipt']) {
      await expect(page.getByText(text, { exact: true })).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByRole('link', { name: 'Back to quarantine queue' }).click()
    await expect(page).toHaveURL(appURL(queue))
    await expect(table).toBeVisible()
    expect(await storage()).toEqual(before)
    expect(unexpectedRequests).toEqual([])
  })
}

test('opens a fresh ingestion record URL and returns to the ingestion queue through the breadcrumb', async ({ page }) => {
  const recordUrl = appURL(`${queue}/QUA-002`)
  await page.goto(recordUrl)
  const heading = page.getByRole('heading', { name: 'Quarantine Record QUA-002' })
  await expect(heading).toBeVisible()
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const active = sidebar.getByRole('link', { name: 'Quarantine', exact: true })
  await expect(active).toHaveClass(/active/)
  await expect(active).not.toHaveAttribute('aria-current', 'page')
  const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  const queueCrumb = breadcrumbs.getByRole('link', { name: 'Ingestion Quarantine Queue', exact: true })
  await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Ingestion Quarantine Queue', 'QUA-002'])
  await expect(breadcrumbs.getByRole('link', { name: 'Review', exact: true })).toHaveAttribute('href', dashboard)
  await expect(queueCrumb).toHaveAttribute('href', queue)
  await expect(breadcrumbs.getByText('QUA-002', { exact: true })).toHaveAttribute('aria-current', 'page')
  await page.reload()
  await expect(page).toHaveURL(recordUrl)
  await expect(heading).toBeVisible()
  await expect(active).toHaveClass(/active/)
  await queueCrumb.click()
  await expect(page).toHaveURL(appURL(queue))
  await expect(page.getByRole('table', { name: 'Quarantined offline items' })).toBeVisible()
})

test('handles a fresh unknown record URL without disclosing a record', async ({ page }) => {
  await page.goto(appURL(`${queue}/QUA-UNKNOWN`))
  await expect(page.getByText('Quarantine record unavailable', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Intake record' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Recorded decision' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to quarantine queue' }).click()
  await expect(page).toHaveURL(appURL(queue))
  await expect(page.getByRole('table', { name: 'Quarantined offline items' })).toBeVisible()
})
