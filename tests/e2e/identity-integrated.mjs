import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
const input = createInterface({ input: process.stdin })
let phase = 'startup',
  server,
  browser
const statuses = []
try {
  const { api, id, password } = JSON.parse((await once(input, 'line'))[0])
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(api) || ['3001', '3000', '5173'].includes(new URL(api).port)) throw Error()
  process.env.VITE_DATA_SOURCE = 'api'
  process.env.VITE_IDENTITY_API_URL = api
  server = await createServer({
    logLevel: 'silent',
    server: { host: '127.0.0.1', strictPort: true, port: 15173, ws: false },
  })
  await server.listen()
  browser = await chromium.launch()
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.route('**/*', (route) =>
    [api, 'http://127.0.0.1:15173'].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort(),
  )
  page.on('response', (r) => {
    if (r.url().startsWith(api + '/'))
      statuses.push([new URL(r.url()).pathname.replace(/[0-9a-f-]{30,}/g, 'id'), r.status()])
  })
  phase = 'login'
  await page.goto('http://127.0.0.1:15173/admin/estates')
  await page.getByRole('textbox', { name: 'Company User ID' }).fill(id)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  phase = 'challenge'
  const box = page.getByRole('textbox', { name: 'Authentication code' })
  await box.waitFor()
  console.log('challenge')
  await box.fill((await once(input, 'line'))[0])
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  phase = 'catalog'
  await page.getByRole('button', { name: 'Add estate' }).click()
  await page.getByLabel('Estate name').fill('Browser Test Estate')
  await page.getByLabel('Region', { exact: false }).last().fill('Central')
  await page.getByLabel('Reason').fill('Disposable integration test')
  phase = 'save'
  const detail = page.waitForResponse((r) => r.url().startsWith(api + '/api/v1/estates/') && r.status() === 200)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await detail
  if (!statuses.some(([path, status]) => path === '/api/v1/estates' && status === 201)) throw Error()
  if ((await (await detail).json()).name !== 'Browser Test Estate') throw Error()
  phase = 'dashboard'
  await page.locator('a[href="/admin"]').first().click()
  await page
    .getByText(/pending activation$/)
    .first()
    .waitFor()
  await page
    .getByText(/^\d+ unread$/)
    .first()
    .waitFor()
  if (await page.locator('a[href="/admin/roles"]').count()) throw Error('Unexpected roles navigation')
  phase = 'profile'
  await page.locator('a[href="/profile"]').first().click()
  phase = 'new address'
  await page.getByText('Change email address', { exact: true }).click()
  await page.locator('input[name=email][type=email]').fill('newbrowser@example.invalid')
  phase = 'current password'
  await page.getByLabel(/Current password for email change/).fill(password)
  phase = 'send'
  await page.getByRole('button', { name: 'Send verification proofs' }).click()
  await page.locator('input[name=currentProof]').waitFor()
  phase = 'contact verification'
  console.log('proofs')
  const pair = JSON.parse((await once(input, 'line'))[0])
  await page.locator('input[name=currentProof]').fill(pair.current)
  await page.locator('input[name=proposedProof]').fill(pair.proposed)
  await page.getByRole('button', { name: 'Confirm email change' }).click()
  await page.waitForURL('**/login')
  phase = 'reminder'
  await page.goto('http://127.0.0.1:15173/forgot-password')
  await page.getByText('Forgot User ID?', { exact: true }).click()
  await page.getByLabel('Registered email').fill('newbrowser@example.invalid')
  await page.getByRole('button', { name: 'Send User ID reminder' }).click()
  await page.getByText(/If the address belongs/).waitFor()
  console.log('passed')
} catch {
  console.log('failed ' + phase + ' ' + JSON.stringify(statuses.slice(-12)))
  process.exitCode = 1
} finally {
  input.close()
  process.stdin.destroy()
  await browser?.close()
  await server?.close()
}
