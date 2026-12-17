import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)

test('opens password recovery from login with the keyboard', async ({ page }) => {
  await page.goto(appURL('/login'))
  await page.getByRole('link', { name: 'Forgot password?' }).press('Enter')
  await expect(page).toHaveURL(/\/forgot-password$/)
  await expect(page.getByRole('heading', { name: 'Forgot Password?' })).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`renders the Forgot Password card and background at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL('/forgot-password'))
    const card = page.getByRole('main')
    await expect(card.getByRole('heading', { name: 'Forgot Password?' })).toBeVisible()
    await expect(card.getByRole('textbox', { name: 'User ID' })).toBeVisible()
    const backgroundLoaded = await card.evaluate(async (element) => {
      const background = getComputedStyle(element.parentElement!, '::before').backgroundImage
      const url = /^url\("(.*)"\)$/.exec(background)?.[1]
      if (!url) return false
      const image = new Image()
      image.src = url
      await image.decode()
      return image.naturalWidth > 0
    })
    expect(backgroundLoaded).toBe(true)
    const box = await card.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(16)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width - 16)
  })
}
