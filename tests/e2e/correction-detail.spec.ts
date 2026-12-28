import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const queue = '/dev/reviews/corrections'

test('opens the selected correction by keyboard and returns to the filtered queue', async ({ page }) => {
  await page.goto(appURL(`${queue}?status=resubmitted`))
  const link = page.getByRole('link', { name: 'COR-005', exact: true })
  await link.focus()
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(appURL(`${queue}/COR-005?status=resubmitted`))
  await expect(page.getByRole('heading', { name: 'Correction COR-005' })).toBeVisible()
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  await expect(sidebar.getByRole('link', { name: 'Corrections' })).toHaveAttribute('aria-current', 'page')
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumb.getByText('COR-005')).toHaveAttribute('aria-current', 'page')
  await expect(breadcrumb.getByRole('link', { name: 'Correction Queue' })).toHaveAttribute('href', `${queue}?status=resubmitted`)
  await page.getByRole('link', { name: 'Back to correction queue' }).click()
  await expect(page).toHaveURL(appURL(`${queue}?status=resubmitted`))
  await expect(page.getByRole('tab', { name: /^Resubmitted\s*1$/, selected: true })).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`loads and refreshes requested COR-041 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(`${queue}/COR-041?status=requested`))
    const heading = page.getByRole('heading', { name: 'Correction COR-041' })
    await expect(heading).toBeVisible()
    await page.reload()
    await expect(heading).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Revision references' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'OBS-041' })).toHaveAttribute('href', '/dev/reviews/observations/OBS-041')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByRole('link', { name: 'OBS-041' }).click()
    await expect(page.getByRole('heading', { name: /Observation Review.*OBS-041/ })).toBeVisible()
  })
}

test('returns an unknown correction to the queue with only a valid status retained', async ({ page }) => {
  await page.goto(appURL(`${queue}/COR-UNKNOWN?status=requested`))
  await expect(page.getByText('Correction unavailable', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to correction queue' }).click()
  await expect(page).toHaveURL(appURL(`${queue}?status=requested`))
  await expect(page.getByRole('link', { name: 'COR-041' })).toBeVisible()
})
