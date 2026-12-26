import { expect, test } from '@playwright/test'
import { DEVELOPMENT_ACCOUNTS, DEVELOPMENT_PASSWORD } from '../../src/features/identity/infrastructure/developmentAccounts.ts'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })

async function submit(page: import('@playwright/test').Page, userId: string, password: string) {
  await page.getByRole('textbox', { name: 'Company User ID' }).fill(userId)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
}

test('administrator can open every administration page and profile', async ({ page }) => {
  test.setTimeout(90000)
  const admin = DEVELOPMENT_ACCOUNTS.find((account) => account.role === 'ADMINISTRATOR')!
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  for (const path of [
    '/admin', '/admin/users', '/admin/users/new', '/admin/users/USR-002',
    '/admin/users/USR-002/edit', '/admin/users/USR-002/scope',
    '/admin/estates', '/admin/estates/EST-001', '/admin/divisions', '/admin/divisions/DIV-001',
    '/admin/device-sessions', '/admin/device-sessions/DS-3091/recovery',
    '/admin/security', '/admin/audit-logs', '/admin/settings', '/profile', '/forbidden',
  ]) {
    await test.step(path, async () => {
      await page.goto(appURL(path))
      await submit(page, admin.id, DEVELOPMENT_PASSWORD)
      await expect(page).toHaveURL(appURL(path))
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('body')).not.toContainText(/Page not found|Unexpected Application Error/)
      expect(errors).toEqual([])
    })
  }
})

test('expired session offers a fresh login', async ({ page }) => {
  await page.goto(appURL('/session-expired'))
  await expect(page.getByRole('heading', { name: 'Your session has expired' })).toBeVisible()
  await expect(page.locator('a[href="/login"]').first()).toBeVisible()
})

test('supervisor cannot open administration', async ({ page }) => {
  const supervisor = DEVELOPMENT_ACCOUNTS.find((account) => account.role === 'SUPERVISOR')!
  await page.goto(appURL('/admin/users'))
  await submit(page, supervisor.id, DEVELOPMENT_PASSWORD)
  await expect(page.getByText('You do not have permission to access this page.')).toBeVisible()
})
