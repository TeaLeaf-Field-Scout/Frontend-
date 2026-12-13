import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)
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

    const table = page.getByRole('table', { name: 'Recorded observation decisions' })
    await expect(table.getByRole('columnheader')).toHaveText(['Observation', 'Division', 'Recorded decision', 'Date'])
    await expect(table.getByRole('row')).toHaveCount(11)
    const row = table.getByRole('row', { name: /OBS-005/ })
    await expect(row.getByText('Correction requested', { exact: true })).toBeVisible()
    await expect(table.getByText(/Resubmitted|Retake clearer image|QUA-002/)).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 390) {
      const scrollArea = page.getByRole('region', { name: 'Recorded observation decisions scroll area' })
      await scrollArea.focus()
      await expect(scrollArea).toBeFocused()
      await expect(scrollArea).toBeInViewport()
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
