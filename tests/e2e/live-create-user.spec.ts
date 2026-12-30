import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test)
const user = {
  id: '00000000-0000-4000-8000-000000000001',
  companyUserId: 'USR-101',
  fullName: 'Synthetic Administrator',
  role: 'ADMINISTRATOR',
}

for (const authorized of [true, false]) {
  test(`live Create User ${authorized ? 'submits the approved contract' : 'requires management permission'}`, async ({ page }) => {
    const submissions: unknown[] = []
    let finishPending: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { finishPending = resolve })
    if (authorized) await page.setViewportSize({ width: 390, height: 844 })
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request()
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, content-type, x-correlation-id',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      }
      const respond = (json: unknown, status = 200) => route.fulfill({ json, status, headers })
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const path = new URL(request.url()).pathname
      if (path === '/api/v1/auth/login') {
        return respond({ status: 'mfa_required', challenge: { challengeId: 'synthetic-challenge' } })
      }
      if (path === '/api/v1/auth/mfa/verify') {
        return respond({ accessToken: 'synthetic-session', tokenType: 'Bearer', expiresIn: 300, user })
      }
      if (path === '/api/v1/auth/logout') return route.fulfill({ status: 204, headers })
      if (path === '/api/v1/auth/me') return respond(user)
      if (path === '/api/v1/auth/authorization-context') {
        return respond({
          userId: user.id,
          role: user.role,
          authenticationMethods: ['pwd', 'otp'],
          permissions: authorized ? ['identity.users.manage'] : [],
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        })
      }
      if (path === '/api/v1/accounts' && request.method() === 'POST') {
        submissions.push({ bearer: request.headers().authorization, body: request.postDataJSON() })
        if (submissions.length === 2) return respond({ statusCode: 409, message: 'Conflict' }, 409)
        if (submissions.length === 3 || submissions.length === 4) {
          const blocked = submissions.length === 3
          const code = blocked ? 'ACTIVATION_RECIPIENT_DENIED' : 'ACTIVATION_DELIVERY_FAILED'
          return respond({ error: { code, message: 'private diagnostic', correlationId: 'test' } }, blocked ? 400 : 503)
        }
        if (submissions.length === 5) return respond({ message: 'Authentication unavailable' }, 503)
        if (submissions.length === 6) return respond({ statusCode: 401, message: 'Unauthorized' }, 401)
        await pending
        return respond({
          id: '00000000-0000-4000-8000-000000000003',
          companyUserId: 'USR-102',
          status: 'pending',
        }, 201)
      }
      return route.abort()
    })

    await page.goto(appURL('/admin/users/new'))
    await page.getByRole('textbox', { name: 'Company User ID' }).fill(user.companyUserId)
    await page.getByLabel('Password', { exact: true }).fill('synthetic-password')
    await page.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Create user', exact: true })).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Authentication code' }).fill('123456')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    if (!authorized) {
      await expect(page).toHaveURL(/\/home$/)
      await expect(page.getByText('You do not have permission to access this page.')).toBeVisible()
      await expect(page.locator('a[href^="/admin"]')).toHaveCount(0)
      await expect(page.locator('body')).not.toContainText('identity.users.manage')
      await page.getByRole('button', { name: 'Sign Out' }).click()
      await expect(page).toHaveURL(/\/login(\?|$)/)
      expect(submissions).toHaveLength(0)
      return
    }

    async function create() {
      await page.getByLabel('Full name').fill('  Synthetic Supervisor  ')
      await page.getByRole('textbox', { name: /^Email/ }).fill('Supervisor@Example.invalid')
      await page.getByRole('combobox', { name: /^Role/ }).selectOption('SUPERVISOR')
      await page.getByRole('button', { name: 'Create user', exact: true }).click()
    }

    await create()
    try {
      await expect(page.getByRole('button', { name: /Creating/ })).toBeDisabled()
    } finally {
      finishPending?.()
    }
    await expect(page.getByText('USR-102', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expect(page.getByText(/Pending activation/)).toBeVisible()
    expect(submissions).toEqual([{
      bearer: 'Bearer synthetic-session',
      body: { fullName: 'Synthetic Supervisor', email: 'supervisor@example.invalid', role: 'SUPERVISOR' },
    }])
    await page.getByRole('button', { name: 'Create another user' }).click()
    await create()
    await expect(page.getByRole('alert')).toContainText('An account already has this email address')
    expect(submissions).toHaveLength(2)
    for (const message of ['No new account was created', 'created and deactivated', 'Creation could not be confirmed', 'Your session has expired']) {
      await create()
      await expect(page.getByRole('alert')).toContainText(message)
      await expect(page.getByRole('alert')).not.toContainText('private diagnostic')
    }
    expect(submissions).toHaveLength(6)
  })
}
