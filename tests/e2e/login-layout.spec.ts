import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)

const VIEWPORTS: ReadonlyArray<[number, number]> = [
  [320, 640],
  [375, 812],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [3840, 2160],
]

for (const [width, height] of VIEWPORTS) {
  test(`login layout at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(appURL('/login'))
    await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }))
    expect(dimensions.width).toBeLessThanOrEqual(width)
    if (width >= 1024) expect(dimensions.height).toBeLessThanOrEqual(height)

    // Desktop: introduction on the left, card on the right. Below 1024px: one centred column,
    // and on phones the description and feature list give way to the form.
    const card = await page.getByRole('form', { name: 'Log in' }).locator('..').boundingBox()
    const intro = page.getByRole('region', { name: 'Tea Estate Health Monitoring' })
    const introBox = await intro.boundingBox()
    if (!card || !introBox) throw new Error('missing card or introduction box')
    await expect(page.getByRole('img')).toHaveCount(0) // logo images are decorative (alt="")
    if (width >= 1024) {
      expect(card.x).toBeGreaterThanOrEqual(introBox.x + introBox.width - 1)
      expect(card.x + card.width).toBeLessThanOrEqual(width)
    } else {
      expect(Math.abs(card.x + card.width / 2 - width / 2)).toBeLessThan(2)
      expect(card.y).toBeGreaterThan(introBox.y)
    }
    const features = intro.getByRole('list')
    if (width < 768) await expect(features).toBeHidden()
    else await expect(features).toBeVisible()

    const logIn = page.getByRole('button', { name: 'Log In', exact: true })
    for (const control of [
      page.getByRole('textbox', { name: 'Company User ID', exact: true }),
      page.getByLabel('Password', { exact: true }),
      page.getByRole('checkbox', { name: 'Remember User ID' }),
      page.getByRole('link', { name: 'Forgot password?' }),
      logIn,
    ]) {
      await control.scrollIntoViewIfNeeded()
      await expect(control).toBeInViewport()
    }

    // Full-width button at every size, comfortable to tap.
    const button = await logIn.boundingBox()
    const form = await page.getByRole('form', { name: 'Log in' }).boundingBox()
    if (!button || !form) throw new Error('missing layout boxes')
    expect(button.width).toBeGreaterThan(form.width - 2)
    expect(button.height).toBeGreaterThanOrEqual(44)

    await logIn.click()
    await expect(page.getByText('Enter your User ID')).toBeVisible()
    await expect(page.getByText('Enter your password')).toBeVisible()
    await logIn.scrollIntoViewIfNeeded()
    await expect(logIn).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('startup opens Login and supports keyboard-only submission', async ({ page }) => {
  await page.goto(appURL('/'))
  await expect(page).toHaveURL(/\/login$/)
  const userId = page.getByRole('textbox', { name: 'Company User ID', exact: true })
  const password = page.getByLabel('Password', { exact: true })
  const showPassword = page.getByRole('button', { name: 'Show password' })
  const recovery = page.getByRole('link', { name: 'Forgot password?' })
  const submit = page.getByRole('button', { name: 'Log In', exact: true })

  await expect(userId).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(userId).toBeFocused()
  await userId.fill(' usr-123 ')
  await page.keyboard.press('Tab')
  await expect(password).toBeFocused()
  await password.fill('browser-test-input')
  await expect(password).toHaveAttribute('type', 'password')
  await page.keyboard.press('Tab')
  await expect(showPassword).toBeFocused()
  await page.keyboard.press('Space')
  await expect(password).toHaveAttribute('type', 'text')
  await expect(password).toHaveValue('browser-test-input')
  await page.keyboard.press('Space')
  await expect(password).toHaveAttribute('type', 'password')

  const remember = page.getByRole('checkbox', { name: 'Remember User ID' })
  await page.keyboard.press('Tab')
  await expect(remember).toBeFocused()
  await page.keyboard.press('Space')
  await expect(remember).toBeChecked()
  await page.keyboard.press('Tab')
  await expect(recovery).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(submit).toBeFocused()

  const authenticationRequests: string[] = []
  page.on('request', (request) => {
    if (['fetch', 'xhr'].includes(request.resourceType()) || request.method() !== 'GET') {
      authenticationRequests.push(request.url())
    }
  })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('Sign-in service unavailable')
  await expect(password).toHaveValue('')
  await expect(userId).toHaveValue(' usr-123 ')
  await expect(submit).toBeEnabled()
  await expect(page).toHaveURL(/\/login$/)
  const identityOrigin = new URL(process.env.VITE_IDENTITY_API_URL ?? 'http://localhost:3001').origin
  expect(authenticationRequests).toEqual([identityOrigin + '/api/v1/auth/login'])
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
})

test('rejects email addresses and malformed company IDs', async ({ page }) => {
  await page.goto(appURL('/login'))
  const userId = page.getByRole('textbox', { name: 'Company User ID', exact: true })
  const password = page.getByLabel('Password', { exact: true })
  const submit = page.getByRole('button', { name: 'Log In', exact: true })

  await password.fill('browser-test-input')
  await userId.fill('person@example.test')
  await submit.click()
  await expect(page.getByText('Log in with your company User ID, not an e-mail address')).toBeVisible()
  await expect(userId).toBeFocused()
  await userId.fill('USR-12')
  await expect(page.getByText('Enter a valid User ID, for example USR-003')).toBeVisible()
  await expect(page.getByText('Sign-in service unavailable')).toHaveCount(0)
})

test('login remains scrollable and controls reachable at 200% desktop zoom equivalent', async ({ page }) => {
  // Browser zoom halves the CSS viewport: 1280 x 720 physical pixels at 200%.
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto(appURL('/login'))
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await expect(page.getByText('Enter your User ID')).toBeVisible()
  await expect(page.getByText('Enter your password')).toBeVisible()
  const secure = page.getByText('Authorized company personnel only')
  await secure.scrollIntoViewIfNeeded()
  await expect(secure).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(640)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(360)
})
