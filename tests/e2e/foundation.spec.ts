import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)

test('opens the branded shell and recovers from an unknown route', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(appURL('/unknown-route'))
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Go home' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fhome$/)
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  const logo = page.locator('header img')
  await expect.poll(() => logo.evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth > 0)).toBe(true)
  expect((await page.request.get(appURL('/favicon.png'))).headers()['content-type']).toContain('image/png')
  expect(errors).toEqual([])
})

test('navigates home from the mobile drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(appURL('/unknown-route'))
  await page.getByRole('button', { name: 'Open navigation' }).click()
  const drawer = page.getByRole('dialog', { name: 'Navigation' })
  await expect(drawer).toBeVisible()
  await drawer.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(drawer).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
})

test.describe('Review fixture navigation', () => {
  const previewURL = registerTestServer(test, { fixtureAuth: true })

  test('opens the development Dashboard from the branded shell', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(previewURL('/unknown-route'))
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
    await expect(page).toHaveURL(/\/dev\/reviews\/dashboard$/)
    await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
    await expect(page.getByText('Development Preview — Fixture Data')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('aria-current', 'page')
    const logo = page.getByRole('link', { name: 'TeaLeaf Field Scout home' }).locator('img')
    await expect.poll(() => logo.evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth > 0)).toBe(true)
    expect(errors).toEqual([])
  })

  test('navigates to the development Dashboard from the mobile drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(previewURL('/unknown-route'))
    await page.getByRole('button', { name: 'Open navigation' }).click()
    const drawer = page.getByRole('dialog', { name: 'Navigation' })
    await expect(drawer).toBeVisible()
    await drawer.getByRole('link', { name: 'Dashboard', exact: true }).click()
    await expect(drawer).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
  })
})
