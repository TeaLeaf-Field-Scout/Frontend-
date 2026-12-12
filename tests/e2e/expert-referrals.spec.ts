import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)
const dashboard = '/dev/reviews/dashboard'
const referrals = '/dev/reviews/referrals'

test('opens Expert Referrals from the sidebar and Dashboard KPI with active navigation and breadcrumbs', async ({ page }) => {
  await page.goto(appURL(dashboard))
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const link = sidebar.getByRole('link', { name: 'Expert Referrals', exact: true })
  await link.click()
  await expect(page).toHaveURL(appURL(referrals))
  await expect(link).toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByRole('link', { name: 'Dashboard', exact: true })).not.toHaveAttribute('aria-current', 'page')
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumb.getByText('Expert Referrals')).toHaveAttribute('aria-current', 'page')
  await breadcrumb.getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(appURL(dashboard))
  await page.getByRole('main').getByRole('link', { name: /^Active referrals/ }).click()
  await expect(page.getByRole('heading', { name: 'Expert Referral Status' })).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`refreshes Expert Referrals and opens observation details by keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const unexpectedRequests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        unexpectedRequests.push(`${request.method()} ${request.url()}`)
      }
    })
    const savedState = () => page.evaluate(() => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
    }))

    await page.goto(appURL(`${referrals}?sent=REF-042`))
    await expect(page.getByRole('heading', { name: 'REF-042 progress' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'REF-042 progress' })).toBeVisible()
    const storageBefore = await savedState()
    const table = page.getByRole('table', { name: 'Expert referrals' })
    const referral = table.getByRole('button', { name: 'REF-023', exact: true })
    await referral.focus()
    await page.keyboard.press('Enter')
    await expect(referral).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: 'REF-023 progress' })).toBeVisible()
    await expect(page.getByText('Linked case: CASE-023')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 390) {
      const scrollArea = page.getByRole('region', { name: 'Expert referrals scroll area' })
      expect(await scrollArea.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true)
    }
    expect(await savedState()).toEqual(storageBefore)
    await expect(page.getByRole('button', { name: /refer an observation|assign|close|submit/i })).toHaveCount(0)

    const observation = table.getByRole('link', { name: 'OBS-023', exact: true })
    await observation.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL('/dev/reviews/observations/OBS-023'))
    await expect(page.getByRole('heading', { name: /Observation Review.*OBS-023/ })).toBeVisible()
    expect(unexpectedRequests).toEqual([])
  })
}
