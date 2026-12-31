import { expect, test } from '@playwright/test'
import { DEVELOPMENT_ACCOUNTS, DEVELOPMENT_PASSWORD } from '../../src/features/identity/infrastructure/developmentAccounts.ts'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })

async function submit(page: import('@playwright/test').Page, userId: string, password: string) {
  await page.getByRole('textbox', { name: 'Company User ID' }).fill(userId)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
}

async function expectSupervisorDashboard(page: import('@playwright/test').Page) {
  await expect(page).toHaveURL(appURL('/reviews/dashboard'))
  await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
  await expect(page.getByText('Development Preview — Fixture Data', { exact: true })).toBeVisible()
}

for (const account of DEVELOPMENT_ACCOUNTS) {
  test(`${account.role} can sign in and signs out to the protected-route login`, async ({ page }) => {
    await page.goto(appURL('/home'))
    await expect(page).toHaveURL(/\/login\?next=%2Fhome$/)
    await submit(page, account.id.toLowerCase(), DEVELOPMENT_PASSWORD)
    if (account.role === 'SUPERVISOR') await expectSupervisorDashboard(page)
    else await expect(page).toHaveURL(appURL('/home'))
    await expect(page.getByRole('heading', { name: 'TeaLeaf Field Scout' })).toBeVisible()
    await expect(page.getByText('Demo data', { exact: true }).first()).toBeVisible()
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
    await page.getByRole('button', { name: 'Sign Out' }).click()
    const next = account.role === 'SUPERVISOR' ? '/reviews/dashboard' : '/home'
    await expect(page).toHaveURL(appURL('/login?next=' + encodeURIComponent(next)))
    await page.goto(appURL('/home'))
    await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  })
}

test('rejects malformed IDs, unknown accounts and incorrect passwords', async ({ page }) => {
  await page.goto(appURL('/login'))
  await submit(page, 'malformed', DEVELOPMENT_PASSWORD)
  await expect(page.getByText('Enter a valid User ID, for example USR-003')).toBeVisible()
  await submit(page, 'USR-9999', DEVELOPMENT_PASSWORD)
  await expect(page.getByRole('alert')).toContainText('The User ID or password is incorrect.')
  await submit(page, DEVELOPMENT_ACCOUNTS[0].id, 'incorrect-password')
  await expect(page.getByRole('alert')).toContainText('The User ID or password is incorrect.')
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await expect(page).toHaveURL(/\/login$/)
})

test('remembers only the company User ID after fixture sign-in and clears it on opt-out', async ({ page }) => {
  const account = DEVELOPMENT_ACCOUNTS.find(({ role }) => role === 'SUPERVISOR')
  if (!account) throw new Error('Supervisor fixture account is required')
  await page.goto(appURL('/login'))
  const remember = page.getByRole('checkbox', { name: 'Remember User ID' })
  await remember.check()
  await submit(page, account.id.toLowerCase(), DEVELOPMENT_PASSWORD)
  await expectSupervisorDashboard(page)
  expect(await page.evaluate(() => Object.entries(localStorage))).toEqual([['tealeaf.rememberedUserId', account.id]])
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await page.getByRole('button', { name: 'Sign Out' }).click()
  await expect(page.getByRole('textbox', { name: 'Company User ID' })).toHaveValue(account.id)
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await expect(remember).toBeChecked()
  await remember.uncheck()
  await submit(page, account.id, DEVELOPMENT_PASSWORD)
  await expectSupervisorDashboard(page)
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

test('uses Home for an external redirect and discards the session on reload', async ({ page }) => {
  await page.goto(appURL('/login?next=https%3A%2F%2Fexample.test'))
  await submit(page, DEVELOPMENT_ACCOUNTS[0].id, DEVELOPMENT_PASSWORD)
  await expect(page).toHaveURL(appURL('/home'))
  await page.reload()
  await expect(page).toHaveURL(/\/login\?next=%2Fhome$/)
})

test('uses Home for a destination that has not been implemented', async ({ page }) => {
  await page.goto(appURL('/login?next=%2Fadmin%2Funknown'))
  await submit(page, DEVELOPMENT_ACCOUNTS[0].id, DEVELOPMENT_PASSWORD)
  await expect(page).toHaveURL(appURL('/home'))
})
