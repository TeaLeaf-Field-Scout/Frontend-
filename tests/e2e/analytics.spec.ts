import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.js'

const screens = [
  ['', 'Analytics Dashboard', 'Analytics Dashboard'],
  ['/estates', 'Estate Overview', 'Estate Overview'],
  ['/divisions', 'Division Overview', 'Division Overview'],
  ['/observations', 'Observation Statistics', 'Observation Statistics'],
  ['/diseases', 'Disease Distribution', 'Disease Distribution'],
  ['/suspected-vs-confirmed', 'Suspected vs Confirmed', 'Suspected vs Confirmed Disease Trends'],
  ['/bottlenecks', 'Review Bottlenecks', 'Review Bottlenecks'],
  ['/filters', 'Reporting Filters', 'Reporting Filters'],
] as const
const widths = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 3840]

test.describe('Analytics fixture preview', () => {
  const url = registerTestServer(test, { fixtureAuth: true, analyticsMode: 'demo' })

  for (const [path, label, title] of screens) {
    test(`${label} loads through the sidebar and fits the supported widths`, async ({ page }, testInfo) => {
      await page.goto(url('/analytics-demo'))
      const main = page.getByRole('main')
      await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click()
      await expect(page).toHaveURL(url('/analytics-demo' + path))
      await expect(main.getByRole('heading', { name: title, exact: true })).toBeVisible()
      await expect(main.getByText(/demo snapshot/i).first()).toBeVisible()
      const controls = await page.locator('a[href], button, input, select, textarea, [role="button"]').evaluateAll(elements =>
        elements.filter(element => element.getClientRects().length > 0 && !element.closest('[inert], [hidden]')).map(element => ({
          tag: element.tagName,
          label: element.getAttribute('aria-label') || element.textContent?.trim() || element.getAttribute('name') || '',
          href: element.getAttribute('href'),
          disabled: element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true',
        })),
      )
      await testInfo.attach('control-inventory', { body: JSON.stringify(controls), contentType: 'application/json' })
      const refresh = main.getByRole('button', { name: 'Refresh reporting data' })
      await refresh.click()
      await expect(refresh).toBeEnabled()

      for (const width of widths) {
        await test.step(`${width}px`, async () => {
          await page.setViewportSize({ width, height: 900 })
          await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        })
      }

      await page.reload()
      await expect(main.getByRole('heading', { name: title, exact: true })).toBeVisible()
    })
  }

  test('filter dialog preserves applied scope through refresh and exports CSV', async ({ page }) => {
    await page.goto(url('/analytics-demo'))
    const main = page.getByRole('main')
    await main.getByRole('button', { name: 'Filters', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const estate = dialog.getByLabel('Estate', { exact: true })
    const division = dialog.getByLabel('Division', { exact: true })
    await estate.selectOption('EST-001')
    await expect(division.locator('option[value="DIV-004"]')).toHaveCount(0)
    await division.selectOption('DIV-001')
    await dialog.getByRole('button', { name: 'Apply filters' }).click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/estate=EST-001.*division=DIV-001/)
    await main.getByRole('button', { name: 'Refresh reporting data' }).click()
    await expect(page).toHaveURL(/estate=EST-001.*division=DIV-001/)
    await main.getByRole('button', { name: 'Export', exact: true }).click()
    const download = page.waitForEvent('download')
    await dialog.getByRole('button', { name: /csv/i }).click()
    expect((await download).suggestedFilename()).toMatch(/\.csv$/)
    await expect(dialog).toBeHidden()
    await expect(main.getByRole('button', { name: 'Export', exact: true })).toBeFocused()
    await main.getByRole('button', { name: 'Filters (active)' }).click()
    await dialog.getByRole('button', { name: 'Reset filters' }).click()
    await expect(estate).toHaveValue('')
    await dialog.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page).toHaveURL(url('/analytics-demo'))
  })

  test('legacy demo link opens freshness and mobile navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url('/analytics-demo/freshness'))
    await expect(page).toHaveURL(url('/analytics-demo?freshness=details'))
    const main = page.getByRole('main')
    await expect(main.getByRole('button', { name: 'Hide freshness details', expanded: true })).toBeVisible()
    await main.getByRole('button', { name: 'Hide freshness details' }).click()
    await expect(main.getByRole('button', { name: 'View freshness details', expanded: false })).toBeVisible()
    await main.getByRole('button', { name: 'View freshness details' }).press('Enter')
    await expect(main.getByRole('region', { name: 'Data Freshness details' })).toBeVisible()
    await page.getByRole('button', { name: /open navigation/i }).click()
    const menu = page.getByRole('dialog', { name: 'Navigation' })
    await menu.getByRole('link', { name: 'Estate Overview', exact: true }).click()
    await expect(menu).toBeHidden()
    await expect(main.getByRole('heading', { name: 'Estate Overview', exact: true })).toBeVisible()
    await page.goBack()
    await expect(main.getByRole('heading', { name: 'Analytics Dashboard', exact: true })).toBeVisible()
    await page.goForward()
    await expect(main.getByRole('heading', { name: 'Estate Overview', exact: true })).toBeVisible()
  })
})

test.describe('Analytics access boundaries', () => {
  const url = registerTestServer(test)

  test('production-style default denies all Analytics entry points and excludes the demo', async ({ page }) => {
    for (const [path] of screens) {
      await page.goto(url('/analytics' + path))
      if (path === '') {
        await expect(page).toHaveURL(url('/login?next=%2Fanalytics'))
        await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
      } else {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
      }
      await expect(page.getByRole('heading', { name: 'Analytics Dashboard' })).toHaveCount(0)
    }
    await page.goto(url('/analytics/freshness'))
    await expect(page).toHaveURL(url('/analytics/freshness'))
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.goto(url('/analytics-demo'))
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })
})

test.describe('Local Analytics session failures', () => {
  const url = registerTestServer(test, { analyticsMode: 'local' })

  test('local reporting sign-in preserves the team session boundary', async ({ page }) => {
    const profile = { id: 'reporting-test-user', name: 'Reporting test user', reporting: false,
      signedInAt: '2026-01-01T00:00:00.000Z', csrfToken: 'a'.repeat(64) }
    const reports: string[] = []
    page.on('request', request => { if (request.url().includes('/api/v1/analytics/')) reports.push(request.url()) })
    await page.route('**/api/v1/local-auth/login', route => {
      expect(route.request().postDataJSON().userId).toBe('USR-003')
      return route.fulfill({ json: profile })
    })
    await page.route('**/api/v1/local-auth/session', route => route.fulfill({ json: profile }))
    await page.goto(url('/login'))
    await page.getByRole('textbox', { name: 'Company User ID' }).fill('usr-003')
    await page.getByLabel('Password', { exact: true }).fill('synthetic-test-password')
    await page.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(page).toHaveURL(url('/analytics'))
    await expect(page.getByText('Analytics access denied')).toBeVisible()
    expect(reports).toEqual([])
    await page.goto(url('/home'))
    await expect(page).toHaveURL(url('/login?next=%2Fhome'))
  })

  test('an unauthorized session goes to login before any report fetch', async ({ page }) => {
    const requests: string[] = []
    page.on('request', request => { if (request.url().includes('/api/v1/analytics/')) requests.push(request.url()) })
    await page.route('**/api/v1/local-auth/session', route => route.fulfill({ status: 401 }))
    await page.goto(url('/analytics/freshness'))
    await expect(page).toHaveURL(url('/login'))
    expect(requests).toEqual([])
  })

  test('a failed local session check shows retry and does not render reporting data', async ({ page }) => {
    await page.route('**/api/v1/local-auth/session', route => route.fulfill({ status: 503 }))
    await page.goto(url('/analytics'))
    await expect(page.getByText('Reporting session unavailable')).toBeVisible()
    await page.unroute('**/api/v1/local-auth/session')
    await page.route('**/api/v1/local-auth/session', route => route.fulfill({ status: 401 }))
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect(page).toHaveURL(url('/login'))
  })
})
