import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const queue = '/dev/reviews/corrections'
const status = '?status=resubmitted'
const detail = `${queue}/COR-005`
const comparison = `${detail}/compare`
const differences = 'Field differences between OBSR-005-1 and OBSR-005-2'

test('opens the recorded pair from the filtered queue and preserves the filter on return', async ({ page }) => {
  await page.goto(appURL(queue + status))
  await page.getByRole('link', { name: 'COR-005', exact: true }).click()
  const compare = page.getByRole('link', { name: 'Compare revisions' })
  await compare.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(appURL(comparison + status))
  await expect(page.getByRole('table', { name: differences })).toBeVisible()
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumb.getByText('Compare Revision')).toHaveAttribute('aria-current', 'page')
  await expect(breadcrumb.getByRole('link', { name: 'COR-005' })).toHaveAttribute('href', detail + status)
  await expect(breadcrumb.getByRole('link', { name: 'Correction Queue' })).toHaveAttribute('href', queue + status)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Corrections' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'Back to correction', exact: true }).click()
  await expect(page).toHaveURL(appURL(detail + status))
  await page.getByRole('link', { name: 'Back to correction queue' }).click()
  await expect(page).toHaveURL(appURL(queue + status))
  await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`refreshes the fixed comparison and enlarges candidate evidence at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(comparison))
    await expect(page.getByRole('heading', { name: 'Original vs Revised' })).toBeVisible()
    await page.reload()
    const table = page.getByRole('table', { name: differences })
    await expect(table.getByText('Updated synthetic symptom description')).toBeVisible()
    const base = page.getByRole('region', { name: 'Previous revision: OBSR-005-1' })
    const candidate = page.getByRole('region', { name: 'Compared revision: OBSR-005-2' })
    const left = await base.boundingBox()
    const right = await candidate.boundingBox()
    expect(left).not.toBeNull()
    expect(right).not.toBeNull()
    if (left && right) {
      if (width === 1440) {
        expect(left.y).toBe(right.y)
        expect(right.x).toBeGreaterThan(left.x)
      } else {
        expect(right.y).toBeGreaterThan(left.y)
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const enlarge = candidate.getByRole('button', { name: 'Enlarge evidence for OBSR-005-2' })
    await enlarge.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: /OBSR-005-2/ })
    await expect(dialog.getByRole('img')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(enlarge).toBeFocused()
  })
}

test('handles a requested correction and an unknown ID without showing a comparison', async ({ page }) => {
  await page.goto(appURL(`${queue}/COR-041/compare?status=requested`))
  await expect(page.getByText('No revision to compare')).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to correction', exact: true }).click()
  await expect(page).toHaveURL(appURL(`${queue}/COR-041?status=requested`))
  await expect(page.getByRole('link', { name: 'Compare revisions' })).toHaveCount(0)
  await page.goto(appURL(`${queue}/COR-UNKNOWN/compare?status=requested`))
  await expect(page.getByText('Correction unavailable')).toBeVisible()
  await page.getByRole('link', { name: 'Back to correction queue' }).click()
  await expect(page).toHaveURL(appURL(`${queue}?status=requested`))
})
