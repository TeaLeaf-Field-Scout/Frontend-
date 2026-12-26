import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const dashboard = '/dev/reviews/dashboard'
const corrections = '/dev/reviews/corrections'

test('opens Corrections from the sidebar and Dashboard KPI with active navigation and breadcrumbs', async ({ page }) => {
  await page.goto(appURL(dashboard))
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const link = sidebar.getByRole('link', { name: 'Corrections', exact: true })
  await link.click()

  await expect(page).toHaveURL(appURL(corrections))
  await expect(link).toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByRole('link', { name: 'Observation Review', exact: true })).not.toHaveAttribute('aria-current', 'page')
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumb.getByText('Correction Queue')).toBeVisible()
  await breadcrumb.getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(appURL(dashboard))
  await expect(link).not.toHaveAttribute('aria-current', 'page')

  await page.getByRole('main').getByRole('link', { name: /^Open corrections/ }).click()
  await expect(page).toHaveURL(appURL(corrections))
  await expect(page.getByRole('tab', { name: /^Open\s*2$/, selected: true })).toBeVisible()
})

test('preserves a direct URL status and keyboard tab selection across refresh', async ({ page }) => {
  await page.goto(appURL(`${corrections}?status=requested`))
  const requested = page.getByRole('tab', { name: /^Requested\s*1$/, selected: true })
  const table = page.getByRole('table', { name: 'Correction requests' })
  await expect(requested).toBeVisible()
  await expect(table.getByRole('cell', { name: 'COR-041', exact: true })).toBeVisible()
  await requested.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(appURL(`${corrections}?status=resubmitted`))
  await page.reload()
  await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'COR-005', exact: true })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'COR-041', exact: true })).toHaveCount(0)
  await expect(table.getByRole('link', { name: 'COR-005' })).toHaveAttribute('href', `${corrections}/COR-005?status=resubmitted`)
})

for (const width of [1440, 390]) {
  test(`keeps correction controls and table reachable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(corrections))
    await expect(page.getByRole('heading', { name: 'Correction Queue', exact: true })).toBeInViewport()
    const headings = page.getByRole('table', { name: 'Correction requests' })
    const sort = headings.getByRole('button', { name: 'Correction', exact: true })
    await sort.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(headings.getByRole('columnheader', { name: 'Correction', exact: true })).toHaveAttribute('aria-sort', 'descending')
    await expect(headings.getByRole('cell', { name: /^COR-\d+$/ }).first()).toHaveText('COR-041')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    if (width === 390) {
      const table = page.getByRole('region', { name: 'Correction requests scroll area' })
      expect(await table.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true)
    }
    await expect(page.getByRole('heading', { name: 'Correction lifecycle' })).toBeVisible()
  })
}
