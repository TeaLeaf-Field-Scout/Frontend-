import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const url = registerTestServer(test)
const admin = { id: '00000000-0000-4000-8000-000000000001', companyUserId: 'USR-101', role: 'ADMINISTRATOR', fullName: 'Synthetic Administrator' }
const target = '00000000-0000-4000-8000-000000000002'
const scope = '00000000-0000-4000-8000-000000000003'
const division = '00000000-0000-4000-8000-000000000004'

for (const [role, destination, heading, scoped] of [
  ['SUPERVISOR', '/reviews/dashboard', 'Supervisor Dashboard', false],
  ['SUPERVISOR', '/reviews/dashboard', 'Supervisor Dashboard', true],
  ['DISEASE_EXPERT', '/cases', 'Expert Dashboard', false],
  ['REPORTING_USER', '/analytics', 'Analytics Dashboard', false],
] as const) {
  test(role + (scoped ? ' with queue access' : '') + ' lands on its own verified workspace without management links', async ({ page }) => {
    const user = { ...admin, fullName: 'Synthetic Employee', role }
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, x-correlation-id', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
    let loggedOut = false
    await page.route('**/api/v1/**', async route => {
      const request = route.request()
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const path = new URL(request.url()).pathname
      if (path.endsWith('/logout')) {
        loggedOut = true
        return route.fulfill({ status: 204, headers })
      }
      if (path.endsWith('/login')) return route.fulfill({ headers, json: { accessToken: 'synthetic', tokenType: 'Bearer', expiresIn: 300, user } })
      if (path.endsWith('/me')) return route.fulfill({ headers, json: user })
      if (path.endsWith('/profile')) return route.fulfill({headers, json: {
        ...user, email:'own@example.invalid',permissions:[],scopes:scoped ? [{estateCode:'EST-TEST',divisionCode:'DIV-TEST',permissions:['review.queue.read_scoped']}] : [],
      }})
      if (path.endsWith('/sessions')) return route.fulfill({headers,json:[{id:target,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+300000).toISOString()}]})
      if (path.endsWith('/authorization-context')) return route.fulfill({ headers, json: {
        userId: user.id, sessionId:target, role, permissions: [], authenticationMethods: ['pwd'],
        grants: scoped ? [{estateId:scope,divisionId:division,permission:'review.queue.read_scoped',expiresAt:null}] : [], expiresAt: new Date(Date.now() + 300000).toISOString(),
      } })
      return route.abort()
    })
    await page.goto(url('/login'))
    await page.getByRole('textbox', { name: 'Company User ID' }).fill(user.companyUserId)
    await page.getByLabel('Password', { exact: true }).fill('synthetic-password')
    await page.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page).toHaveURL(url(destination))
    await expect(page.locator('a[href^="/admin"], a[href^="/dev/"]')).toHaveCount(0)
    await expect(page.locator('a[href="/profile"]').first()).toBeVisible()
    await expect(page.locator('a[aria-current="page"]').first()).toHaveAttribute('href', destination)
    if (role === 'SUPERVISOR') await expect(page.getByText('Review access required')).toHaveCount(scoped ? 0 : 1)
    await page.locator('a[href="/profile"]').first().click()
    await expect(page.getByText('own@example.invalid',{exact:true}).first()).toBeVisible()
    await expect(page.getByText(/Current session/).first()).toBeVisible()
    await expect(page.getByText(/EST-TEST/)).toHaveCount(scoped ? 1 : 0)
    await page.getByRole('button', { name: /Account menu for Synthetic Employee/ }).first().click()
    await page.getByText('Sign Out', { exact: true }).first().click()
    await expect(page).toHaveURL(/\/login(\?|$)/)
    expect(loggedOut).toBe(true)
  })
}

test('Administrator authorization editing and login to QR setup', async ({ page }) => {
  const grant = 'Az09-_'.repeat(7) + 'Q'
  const submissions: boolean[] = []
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization, x-correlation-id',
      'access-control-allow-methods': 'POST, OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (req.url().endsWith('/auth/login')) {
      const value = req.postDataJSON().enrollmentAuthorization
      if (value === undefined) return route.fulfill({ status: 403, headers, json: {
        error: { code: 'MFA_ENROLLMENT_AUTHORIZATION_REQUIRED', message: 'Required', correlationId: target },
      } })
      submissions.push(value === grant)
      return route.fulfill({ headers, json: { status: 'mfa_enrollment_required', enrollment: { enrollmentId: 'fixture' } } })
    }
    if (req.url().endsWith('/auth/mfa/enrollment/start') && req.postDataJSON().enrollmentId === 'fixture') {
      return route.fulfill({ headers, json: {
        qrCodeImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        setupKey: null, accountLabel: 'Fixture',
      } })
    }
    return route.abort()
  })
  await page.goto(url('/login'))
  await page.getByRole('textbox', { name: 'Company User ID' }).fill(admin.companyUserId)
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password')
  const login = page.getByRole('button', { name: 'Log In', exact: true })
  await login.click()
  const input = page.getByLabel('Administrator enrollment authorization', { exact: true })
  await input.pressSequentially(grant)
  await expect(input).toHaveValue(grant)
  await input.press('Backspace')
  await input.pressSequentially('Q')
  await page.getByRole('button', { name: 'Show password' }).last().click()
  await expect(input).toHaveAttribute('type', 'text')
  await expect(input).toHaveValue(grant)
  await page.getByRole('button', { name: 'Hide password' }).click()
  await input.selectText()
  await page.keyboard.insertText(' ' + grant + ' ')
  await expect(input).toHaveValue(' ' + grant + ' ')
  await login.click()
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible()
  expect(submissions).toEqual([true])
  await expect(page).toHaveURL(/login\/mfa-setup$/)
})

for (const requiresMfaEnrollment of [true, false]) {
  test('verified activation and password handoff, Administrator ' + requiresMfaEnrollment, async ({ page }) => {
    const fullName = 'Synthetic Invitee'
    let completed = 0
    await page.route('**/api/v1/**', async route => {
      const request = route.request()
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type, authorization, x-correlation-id',
        'access-control-allow-methods': 'POST, OPTIONS',
      }
      if (request.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
      if (request.method() !== 'POST') return route.abort()
      const path = new URL(request.url()).pathname
      const body = request.postDataJSON()
      if (body.activationToken !== 'synthetic-invitation') return route.abort()
      if (path === '/api/v1/auth/activation/verify') {
        return route.fulfill({ headers, json: { userId: target, companyUserId: 'USR-102', fullName, requiresMfaEnrollment } })
      }
      if (path === '/api/v1/auth/activation/complete' && body.newPassword) {
        completed++
        return route.fulfill({ headers, json: { status: 'activated' } })
      }
      return route.abort()
    })
    await page.goto(url('/activate?token=synthetic-invitation'))
    await expect(page.getByText(fullName)).toBeVisible()
    await expect(page.getByText(target, { exact: false })).toHaveCount(0)
    await expect(page.getByText('User ID: USR-102')).toBeVisible()
    await expect(page.getByText('Use 12 to 256 characters.')).toBeVisible()
    await page.getByRole('button', { name: 'Show password' }).first().click()
    await expect(page.getByLabel(/^New Password/)).toHaveAttribute('type', 'text')
    await expect(page.getByLabel(/^Confirm Password/)).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Hide password' }).click()
    await expect(page).toHaveURL(/\/activate$/)
    await page.getByLabel(/^New Password/).fill('Synthetic-only-Example42!')
    await page.getByLabel(/^Confirm Password/).fill('Synthetic-only-Example42!')
    await page.getByRole('button', { name: 'Activate Account' }).click()
    await expect(page.getByRole('textbox', { name: 'Company User ID' })).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    expect(completed).toBe(1)
  })
}

for (const flow of ['recovery', 'management', 'sessions']) {
  test('Identity API browser contract ' + flow, async ({page}) => {
    const writes: string[] = []
    const expiresAt = new Date(Date.now()+300000).toISOString()
    let other = true
    await page.route('**/api/v1/**', async route => {
      const req = route.request()
      const path = new URL(req.url()).pathname.slice('/api/v1'.length)
      const headers = {
        'access-control-allow-origin':'*',
        'access-control-allow-headers':'content-type, authorization, x-correlation-id',
        'access-control-allow-methods':'GET, POST, DELETE, PUT, OPTIONS',
      }
      const respond = (json: unknown) => route.fulfill({headers,json})
      const empty = () => route.fulfill({headers,status:204})
      if(req.method()==='OPTIONS') return empty()
      if(path==='/auth/mfa/recover' && flow==='recovery'){
        const body = req.postDataJSON()
        if(body.companyUserId!==admin.companyUserId || !body.recoveryCode || !body.password) return route.abort()
        writes.push(path)
        return respond({status:'mfa_enrollment_required',enrollment:{enrollmentId:'synthetic'}})
      }
      if(path==='/auth/mfa/enrollment/start') return respond({qrCodeImage:null,setupKey:'synthetic',accountLabel:'Lab'})
      if(flow==='recovery') return route.abort()
      if(path==='/auth/login') return respond({status:'mfa_required',challenge:{challengeId:'synthetic'}})
      if(path==='/auth/mfa/verify') return respond({accessToken:'synthetic',tokenType:'Bearer',expiresIn:300,user:admin})
      if(req.headers().authorization!=='Bearer synthetic') return route.abort()
      const entry = {id:target,fullName:'Directory Subject',companyUserId:'USR-213',role:'SUPERVISOR',email:'subject@example.invalid',createdAt:new Date().toISOString(),status:writes.at(-1)==='suspended'?'suspended':'active'}
      if(path==='/accounts') return respond({items:[entry],total:1})
      if(path==='/accounts/'+target) return respond(entry)
      if(path==='/auth/profile') return respond({...admin,email:'manager@example.invalid',permissions:['identity.users.manage'],scopes:[]})
      if(path==='/auth/me') return respond(admin)
      if(path==='/auth/authorization-context') return respond({userId:admin.id,sessionId:scope,role:admin.role,permissions:['identity.users.manage'],authenticationMethods:['pwd','otp'],expiresAt})
      if(path==='/auth/sessions') return respond((other?[scope,division]:[scope]).map(id=>({id,createdAt:new Date().toISOString(),expiresAt})))
      if(path==='/auth/sessions/'+division && req.method()==='DELETE'){other=false; writes.push('session');return empty()}
      if(path==='/accounts/'+target+'/status' && req.method()==='POST'){writes.push(req.postDataJSON().status);return empty()}
      if(path==='/accounts/'+target+'/review-grants'){
        if(req.method()==='GET') return respond({version:2,grants:[]})
        const body=req.postDataJSON()
        if(req.method()!=='PUT'||body.version!==2||body.grants.length!==1||body.grants[0].estateId!==scope||body.grants[0].divisionId!==division) return route.abort()
        writes.push('grant')
        return respond({version:3,grants:[{...body.grants[0],expiresAt:null}]})
      }
      return route.abort()
    })
    await page.goto(url(flow==='recovery'?'/login':flow==='management'?'/admin/users':'/admin/device-sessions'))
    await page.getByRole('textbox',{name:'Company User ID'}).fill(admin.companyUserId)
    await page.getByLabel('Password',{exact:true}).fill('synthetic-password')
    if(flow==='recovery'){
      await page.getByRole('button',{name:'Use an Administrator recovery code'}).click()
      await page.getByLabel('Administrator recovery code',{exact:true}).fill('x'.repeat(43))
    }
    await page.getByRole('button',{name:'Log In',exact:true}).click()
    if (flow === 'recovery') {
      await expect(page).toHaveURL(/login\/mfa-setup/)
      expect(writes).toEqual(['/auth/mfa/recover'])
      return
    }
    await page.getByRole('textbox',{name:'Authentication code'}).fill('123456')
    await page.getByRole('button',{name:'Verify',exact:true}).click()
    if(flow==='sessions'){
      await page.getByRole('button',{name:'Revoke session',exact:true}).click()
      await expect(page.getByRole('button',{name:'Revoke session',exact:true})).toHaveCount(0)
      expect(writes).toEqual(['session'])
      return
    }
    page.on('dialog',dialog=>dialog.accept())
    await expect(page.getByText('USR-213',{exact:true})).toBeVisible()
    await page.getByText('Directory Subject',{exact:true}).first().click()
    await expect(page.getByRole('tabpanel',{name:'Overview'}).getByText('subject@example.invalid',{exact:true})).toBeVisible()
    await expect(page.getByText(target,{exact:false})).toHaveCount(0)
    await page.getByRole('button',{name:'Suspend',exact:true}).click()
    await expect(page.getByText('Account status updated to suspended.')).toBeVisible()
    await page.getByRole('button',{name:'Resume suspended account'}).click()
    await expect(page.getByText('Account status updated to active.')).toBeVisible()
    await page.getByRole('tab',{name:/Scope/}).click()
    await page.getByRole('link',{name:'Manage scopes'}).click()
    await expect(page.getByRole('heading',{name:'User Scope Assignment'})).toBeVisible()
    await expect(page.getByText('USR-213',{exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:'Suspend'})).toHaveCount(0)
    await page.getByRole('button',{name:'Load grants'}).click()
    await page.getByLabel('Estate UUID').fill(scope)
    await page.getByLabel('Division UUID').fill(division)
    await page.getByRole('button',{name:'Add to draft'}).click()
    await page.getByRole('button',{name:'Save grant set'}).click()
    await expect(page.getByText(/Saved version 3/)).toBeVisible()
    expect(writes).toEqual(['suspended','active','grant'])
  })
}
