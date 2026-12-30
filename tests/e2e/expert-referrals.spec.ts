import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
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

    const diagnosis = page.getByRole('link', { name: 'View diagnosis details' })
    await diagnosis.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(`${referrals}/REF-023/diagnosis?sent=REF-042&selected=REF-023`))
    await expect(page.getByRole('heading', { name: 'Expert Diagnosis · REF-023' })).toBeVisible()
    await expect(page.getByText('Brown blight', { exact: true })).toBeVisible()
    await expect(page.getByText('Awaiting diagnosis', { exact: true })).toBeVisible()
    await expect(page.getByText('CASE-023', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /record|assign|close|submit|edit/i })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const back = page.getByRole('link', { name: 'Back to Expert Referrals' })
    await back.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(`${referrals}?sent=REF-042&selected=REF-023`))
    await expect(page.getByRole('heading', { name: 'REF-023 progress' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'REF-023 progress' })).toBeVisible()
    expect(await savedState()).toEqual(storageBefore)

    const observation = table.getByRole('link', { name: 'OBS-023', exact: true })
    await observation.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL('/dev/reviews/observations/OBS-023'))
    await expect(page.getByRole('heading', { name: /Observation Review.*OBS-023/ })).toBeVisible()
    expect(unexpectedRequests).toEqual([])
  })
}

test('loads Expert Diagnosis directly and after refresh, then returns through the referral breadcrumb', async ({ page }) => {
  const url = appURL(`${referrals}/REF-006/diagnosis?sent=REF-006`)
  await page.goto(url)
  const heading = page.getByRole('heading', { name: 'Expert Diagnosis · REF-006' })
  await expect(heading).toBeVisible()
  await expect(page.getByText('Expert-reviewed demo diagnosis; not machine-generated', { exact: true })).toBeVisible()
  const sidebar = page.getByRole('navigation', { name: 'Main', exact: true })
  const active = sidebar.getByRole('link', { name: 'Expert Referrals', exact: true })
  await expect(active).toHaveAttribute('aria-current', 'page')
  const breadcrumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(breadcrumbs.getByRole('listitem')).toHaveText(['Review', 'Expert Referrals', 'Expert Diagnosis'])
  await expect(breadcrumbs.getByText('Expert Diagnosis', { exact: true })).toHaveAttribute('aria-current', 'page')
  const crumb = breadcrumbs.getByRole('link', { name: 'Expert Referrals' })
  await expect(crumb).toHaveAttribute('href', `${referrals}?sent=REF-006`)
  await page.reload()
  await expect(page).toHaveURL(url)
  await expect(heading).toBeVisible()
  await expect(active).toHaveAttribute('aria-current', 'page')
  await crumb.click()
  await expect(page).toHaveURL(appURL(`${referrals}?sent=REF-006`))
  await expect(page.getByRole('heading', { name: 'REF-006 progress' })).toBeVisible()
})

test('shows an unavailable state for an unknown Expert Diagnosis URL', async ({ page }) => {
  await page.goto(appURL(`${referrals}/REF-UNKNOWN/diagnosis`))
  await expect(page.getByText('Expert diagnosis details unavailable', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Referral and case' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Recorded diagnosis' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to Expert Referrals' }).click()
  await expect(page).toHaveURL(appURL(referrals))
  await expect(page.getByRole('table', { name: 'Expert referrals' })).toBeVisible()
})

for (const width of [320, 1280]) {
  test('FM-B02 referral context and long identifier at ' + width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    const id = 'REF-' + 'x'.repeat(96)
    await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()) + '\n' +
        'dashboardWorkspace.referrals.push({...dashboardWorkspace.referrals[0], id: ' + JSON.stringify(id) + '});' +
        'dashboardWorkspace.referrals.push({...dashboardWorkspace.referrals[0], id: "REF-AMBIGUOUS"}, {...dashboardWorkspace.referrals[0], id: "REF-AMBIGUOUS"});' })
    })
    await page.goto(appURL(referrals + '?sent=REF-042'))
    const table = page.getByRole('table', { name: 'Expert referrals' })
    const button = table.getByRole('button', { name: id, exact: true })
    await expect(table.getByRole('button', { name: 'REF-AMBIGUOUS' })).toHaveCount(0)
    await expect(table.locator('tr[tabindex]')).toHaveCount(0)
    if (width === 320) {
      const scrollArea = page.getByRole('region', { name: 'Expert referrals scroll area' })
      expect(await scrollArea.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true)
      const ordinaryRow = table.getByRole('row', { name: /REF-006/ })
      expect(await ordinaryRow.evaluate((row) => row.getBoundingClientRect().height)).toBeLessThan(150)
    }
    await button.focus()
    await expect(button).toBeFocused()
    await expect(button).toHaveCSS('box-shadow', /rgba?\(/)
    await page.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: id + ' progress' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: testInfo.outputPath('referrals.png'), fullPage: true })
    await page.getByRole('link', { name: 'View diagnosis details' }).press('Enter')
    await expect(page.getByRole('heading', { name: 'Expert Diagnosis \u00b7 ' + id })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: testInfo.outputPath('diagnosis.png'), fullPage: true })
    await page.reload()
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Expert Referrals' }).click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(appURL(referrals + '?sent=REF-042&selected=' + id))
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}
