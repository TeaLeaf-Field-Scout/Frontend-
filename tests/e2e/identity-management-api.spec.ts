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
    await expect(page.getByText(/Current session/)).toHaveCount(0)
    await page.getByText('Sign-ins, alerts and sessions',{exact:true}).click()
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

for (const flow of ['estate-filter','alerts','security-states','security-pages','history-states','roles','edit','edit-conflict','edit-inactive','edit-protected','edit-self','edit-navigation','edit-staff','edit-role','edit-protected-role','profile-email','profile-password','edit-isolation','restricted','recovery', 'management', 'sessions','dashboard','estate-view','division-view','division-list','catalog','preferences','settings','audit','assignments']) {
  test('Identity API browser contract ' + flow, async ({page}) => {
    const writes: string[] = []
    const startedAt = new Date().toISOString()
    const expiresAt = new Date(Date.now()+300000).toISOString()
    const reads: Record<string, number> = {}
    let actor = admin
    const editing = flow.startsWith('edit')
    const accountId = flow === 'edit-self' ? admin.id : target
    const detailPath = '/admin/users/' + accountId
    let employeeId: string | null = flow === 'edit-navigation' ? null : 'E1'
    let personal = {version:1,fullName:admin.fullName,preferredLanguage:'en',phone:'0771234567'}
    let staffVersion = 1
    let roleVersion = 1
    let currentRole = flow === 'edit-protected-role' || flow === 'edit-protected' || flow === 'edit-self' ? 'ADMINISTRATOR' : 'SUPERVISOR'
    let status = flow === 'edit-inactive' ? 'suspended' : 'active'
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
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
      if(path==='/auth/mfa/verify') return respond({accessToken:'synthetic',tokenType:'Bearer',expiresIn:300,user:actor})
      if(path==='/auth/logout') return empty()
      if(req.headers().authorization!=='Bearer synthetic') return route.abort()
      const entry = {id:accountId,fullName:'Directory Subject',companyUserId:'USR-213',role:currentRole,email:'subject@example.invalid',createdAt:startedAt,status}
      if(path==='/estates/'+scope && req.method()==='PUT'){
        const body=req.postDataJSON()
        if(body.version!==1||body.status!=='active'||body.name!=='Edited Estate'||body.code) return route.abort()
        writes.push('estate-edit')
        return respond({id:scope,code:'EST-019',name:body.name,region:'Hill',version:2,status:'active',divisionCount:1})
      }
      if(path==='/estates/'+scope) return respond({id:scope,code:'EST-019',name:'Synthetic Estate',region:'Hill',version:1,status:'active',divisionCount:1})
      if(path==='/divisions/'+division){
        if(req.method()==='PUT'){
          const body=req.postDataJSON()
          if(body.version===1 && body.status==='active' && body.name==='Edited Division' && !body.estateId && !body.code){
            writes.push('division-edit')
            return respond({id:division,estateId:scope,code:'DIV-023',name:body.name,version:2,status:'active'})
          }
          if(body.version!==1 || body.status!=='inactive') return route.abort()
          writes.push('disable')
          return route.fulfill({headers,status:503,json:{message:'Service unavailable'}})
        }
        return respond({id:division,estateId:scope,code:'DIV-023',name:'Test Division',version:1,status:'active'})
      }
      if(path==='/estates'){
        const row={id:scope,code:'EST-019',name:'Synthetic Estate',region:'Hill',version:1,status:'active',divisionCount:1}
        if(req.method()==='POST'){
          const input=req.postDataJSON()
          if(input.name!=='New Estate'||input.reason!=='Test creation'||input.code)return route.abort()
          writes.push('estate')
          return respond({...row,name:input.name,code:'EST-020',id:target})
        }
        return respond({total:1,items:[row]})
      }
      if(path==='/divisions')return respond({total:1,items:[{id:division,estateId:scope,code:'DIV-023',name:'Test Division',version:1,status:'active'}]})
      if(path==='/accounts/'+target+'/assignments'){
        if(req.method()==='PUT'){
          const input=req.postDataJSON()
          if(input.version!==1||input.pairs.length!==1||input.pairs[0].estateId!==scope||input.pairs[0].divisionId!==division)return route.abort()
          writes.push('pair')
        }
        return respond(flow==='management'?{version:2,pairs:[{estateId:scope,divisionId:division,estateCode:'EST-201',divisionCode:'DIV-202'}]}:{version:1,pairs:[]})
      }
      if(path==='/accounts/'+target+'/assignments/history')return respond({total:0,items:[]})
      if(path==='/audit-events'){
        const params=new URL(req.url()).searchParams
        if(params.get('search')==='TEST-42')return respond({total:2,items:['capability_granted','capability_revoked'].map(event=>({
          occurredAt:'2026-12-27T19:28:07Z',event,actor:null,target:'USR-213',source:'operator',actorType:'operator',
          permission:'identity.audit.read',ticket:'TEST-42',reason:null,operator_login:'hidden-login',evidence:'hidden-evidence',
        }))})
        const event=params.get('search')==='estate'?'estate':params.get('page')==='2'?'active':'synthetic_audit'
        return respond({total:event==='estate'?1:21,items:[{occurredAt:'2026-12-27T19:28:07Z',event,actor:admin.companyUserId,target:'USR-213'}]})
      }
      if(path==='/settings')return respond({version:0,published:null,draft:null})
      if(path==='/settings/draft'){
        if(req.postDataJSON().version!==0)return route.abort()
        writes.push('draft')
        return respond({version:1,id:scope,state:'draft'})
      }
      if(path==='/auth/profile/details')return respond(personal)
      if(path==='/auth/profile' && req.method()==='PUT'){
        const body=req.postDataJSON()
        writes.push(JSON.stringify(body))
        personal={...body,version:body.version+1}
        actor={...actor,fullName:body.fullName}
        return respond(personal)
      }
      if(req.method()==='POST' && ['/auth/email-change/request','/auth/email-change/confirm','/auth/password/change'].includes(path)){
        writes.push(path+' '+Object.keys(req.postDataJSON()).sort().join(','))
        return empty()
      }
      if(path==='/auth/notification-preferences'){
        if(req.method()==='PUT')writes.push('preference')
        return respond({version:1,weeklySummary:false,deviceSessionAlerts:false,reviewEscalations:false})
      }
      if(req.method()==='GET') reads[path] = (reads[path] ?? 0) + 1
      if(flow==='history-states' && path==='/auth/login-history'){
        if(reads[path]===1){
          await pending
          return route.fulfill({headers,status:503,json:{}})
        }
        return respond({total:0,items:[]})
      }
      if(flow==='security-pages' && (path==='/auth/security-alerts'||path==='/auth/login-history')){
        const query = new URL(req.url()).searchParams
        const last = query.get('page')==='2'
        const filtered = query.get('unread')==='true'
        if(filtered) return respond({total:0,unreadCount:0,items:[]})
        const items = Array.from({length:last?1:10},(_,i)=>{
          const instant = new Date(Date.parse('2026-12-28T09:28:07Z') - ((last?10:0)+i)*7200000).toISOString()
          return path==='/auth/login-history' ? {signedInAt:instant} : {
            id:scope.slice(0,-2)+String((last?10:0)+i).padStart(2,'0'),
            event:last?'unknown_private_code':'session_created',occurredAt:instant,read:true,
          }
        })
        return respond({total:11,unreadCount:0,items})
      }
      if(flow==='security-states' && path==='/auth/security-alerts'){
        if(reads[path]===1){
          await pending
          return route.fulfill({headers,status:503,json:{}})
        }
        return respond({total:0,unreadCount:0,items:[]})
      }
      if(path==='/auth/login-history')return respond({total:1,items:[{signedInAt:expiresAt}]})
      if(path==='/auth/security-alerts')return respond({total:1,unreadCount:writes.length?0:1,items:[{id:scope,event:'password_changed',occurredAt:new Date().toISOString(),read:!!writes.length}]})
      if(path==='/auth/security-alerts/'+scope+'/read'&&req.method()==='PUT'){writes.push('read');return respond({id:scope,read:true})}
      if(path==='/roles')return respond((editing?['ADMINISTRATOR','SUPERVISOR','REPORTING_USER']:['SUPERVISOR','REPORTING_USER']).map(role=>({role,eligiblePermissions:['eligible.only'],application:'web',mfaRequired:false})))
      if(path==='/accounts/'+target+'/permissions')return respond([{permission:'review.details.read',estateCode:'EST-201',divisionCode:'DIV-202',effective:true}])
      if(path==='/accounts/'+target+'/staff'){
        if(req.method()==='PUT'){
          const body=req.postDataJSON()
          writes.push(JSON.stringify(body))
          employeeId=body.employeeId.toUpperCase()
          staffVersion++
        }
        return respond({employeeId,version:staffVersion})
      }
      if(path==='/accounts/'+target+'/role'){
        if(req.method()==='PUT'){
          const body=req.postDataJSON()
          writes.push(JSON.stringify(body))
          roleVersion++
          if(flow==='edit-conflict' && roleVersion===2) return route.fulfill({headers,status:409,json:{}})
          currentRole=body.role
        }
        return respond({role:currentRole,version:roleVersion})
      }
      if(path==='/accounts/'+target+'/sessions' && req.method()==='DELETE'){writes.push('revoke');return empty()}
      if(path==='/accounts/statistics') return respond({totalUsers:7,activeUsers:5,pendingUsers:2,estateCount:1,divisionCount:1,activeSessions:3,usersByRole:[{role:'ADMINISTRATOR',count:2},{role:'SUPERVISOR',count:5}]})
      if(path==='/accounts') {
        if(flow==='estate-view'||flow==='division-view'){
          const params=new URL(req.url()).searchParams
          if(params.get('status')!=='active'||params.get('estateId')!==scope||
             params.get('divisionId')!==(flow==='division-view'?division:null)) return route.abort()
        }
        return respond({items:[entry],total:1})
      }
      if(path==='/accounts/'+accountId) return respond(entry)
      if(path==='/auth/profile') return respond({...actor,mfaEnrolled:flow==='alerts'?false:flow==='security-pages'?true:undefined,email:'manager@example.invalid',permissions:flow==='dashboard'?['identity.users.manage','identity.audit.read','identity.organization.manage']:flow==='audit'?['identity.users.manage','identity.audit.read']:['estate-view','division-view','division-list','catalog','management','assignments','estate-filter'].includes(flow)?['identity.users.manage','identity.organization.manage']:flow==='edit-staff'?['identity.users.manage','identity.staff.manage']:['edit-role','edit-protected-role'].includes(flow)?['identity.users.manage','identity.roles.manage']:editing?['identity.users.manage','identity.roles.manage','identity.staff.manage','identity.organization.manage']:['identity.users.manage'],scopes:[]})
      if(path==='/auth/me') return respond(actor)
      if(path==='/auth/authorization-context') return respond({userId:actor.id,sessionId:scope,role:actor.role,permissions:['identity.users.manage'],authenticationMethods:['pwd','otp'],expiresAt})
      if(path==='/auth/sessions') return respond((other?[scope,division]:[scope]).map(id=>({id,createdAt:startedAt,expiresAt})))
      if(path==='/auth/sessions/'+division && req.method()==='DELETE'){other=false; writes.push('session');return empty()}
      if(path==='/accounts/'+target+'/status' && req.method()==='POST'){status=req.postDataJSON().status;writes.push(status);return empty()}
      if(path==='/accounts/'+target+'/review-grants'){
        if(req.method()==='GET') return respond({version:2,grants:[]})
        const body=req.postDataJSON()
        if(req.method()!=='PUT'||body.version!==2||body.grants.length!==1||body.grants[0].estateId!==scope||body.grants[0].divisionId!==division) return route.abort()
        writes.push('grant')
        return respond({version:3,grants:[{...body.grants[0],expiresAt:null}]})
      }
      return route.abort()
    })
    const destination:Record<string,string>={'estate-filter':'/admin/users',roles:'/admin/roles',alerts:'/admin/security','security-states':'/admin/security','security-pages':'/admin/security','history-states':'/admin/security',edit:detailPath+'/edit','edit-conflict':detailPath+'/edit','edit-navigation':'/admin/users','edit-staff':'/admin/users','edit-role':'/admin/users','edit-protected-role':'/admin/users','profile-email':'/profile','profile-password':'/profile','edit-isolation':detailPath,'edit-self':detailPath+'/edit','edit-protected':detailPath+'/edit','edit-inactive':detailPath+'/edit',restricted:'/admin/users/'+target+'/edit','estate-view':'/admin/estates/EST-019','division-view':'/admin/divisions/DIV-023','division-list':'/admin/divisions',dashboard:'/admin',catalog:'/admin/estates',settings:'/admin/settings',audit:'/admin/audit-logs',preferences:'/profile',assignments:'/admin/users/'+target+'/scope'}
    await page.goto(url(destination[flow]??(flow==='recovery'?'/login':flow==='management'?'/admin/users':'/admin/device-sessions')))
    await page.getByRole('textbox',{name:'Company User ID'}).fill(admin.companyUserId)
    await page.getByLabel('Password',{exact:true}).fill('synthetic-password')
    if(flow==='recovery'){
      await page.getByRole('button',{name:'Use an Administrator recovery code'}).click()
      await page.getByLabel('Administrator recovery code',{exact:true}).fill('x'.repeat(43))
    }
    await page.getByRole('button',{name:'Log In',exact:true}).click()
    if(flow==='recovery'){
      await expect(page).toHaveURL(/login\/mfa-setup/)
      expect(writes).toEqual(['/auth/mfa/recover'])
      return
    }
    await page.getByRole('textbox',{name:'Authentication code'}).fill('123456')
    await page.getByRole('button',{name:'Verify',exact:true}).click()
    if(['dashboard','management','sessions','audit','preferences','alerts'].includes(flow)){
      await expect(page.locator('h1').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      for(const width of [1920,1440,1366,1024,768,390]){
        await page.setViewportSize({width,height:900})
        await page.evaluate(()=>document.fonts.ready)
        if(process.env.TL_REFINE && [1440,390].includes(width))
          await page.screenshot({path:'D:/TeaLeaf-Microservices/identity-feature-audit/refine-'+process.env.TL_REFINE+'-'+flow+'-'+width+'.png',fullPage:true})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      await page.setViewportSize({width:1280,height:900})
      if(flow==='dashboard'){
        await expect(page.getByText('2 pending activation')).toBeVisible()
        await expect(page.getByText('Add User',{exact:true})).toHaveCount(0)
        await expect(page.getByRole('table',{name:'Recent administrative activity'})).toBeVisible()
        await expect(page.getByText('2 inactive',{exact:true})).toHaveCount(0)
        return
      }
    }
    if(flow==='estate-filter'){
      await expect(page.getByText('No assignments',{exact:true})).toBeVisible()
      await page.getByRole('combobox',{name:/Estate:/}).click()
      const filtered=page.waitForRequest(req=>new URL(req.url()).searchParams.get('estateId')===scope&&req.method()==='GET')
      await page.getByRole('option',{name:'Synthetic Estate'}).click()
      expect(new URL((await filtered).url()).pathname).toBe('/api/v1/accounts')
      return
    }
    if(flow==='history-states'){
      await page.getByRole('tab',{name:'Login History'}).click()
      await expect(page.getByText('Loading history...')).toBeVisible()
      release()
      await page.getByRole('button',{name:'Retry history'}).click()
      await expect(page.getByText('No successful sign-ins recorded.')).toBeVisible()
      await expect(page.getByRole('region',{name:'Total recorded sign-ins'})).toContainText('0')
      await expect(page.getByText('None recorded')).toBeVisible()
      await expect(page.getByRole('navigation',{name:'Pagination'})).toHaveCount(0)
      return
    }
    if(flow==='security-pages'){
      await expect(page.getByRole('region',{name:'MFA enrollment'}).getByText('Enrolled',{exact:true})).toBeVisible()
      const panel = page.getByRole('tabpanel')
      await page.getByRole('tab',{name:'Security Events'}).click()
      await expect(panel.getByText('Session started',{exact:true})).toHaveCount(10)
      await panel.getByRole('button',{name:'Next',exact:true}).click()
      await expect(panel.getByText('Account security event')).toBeVisible()
      await expect(panel).not.toContainText('unknown_private_code')
      await panel.getByLabel('Unread only').check()
      await expect(panel.getByText('No unread security alerts')).toBeVisible()
      await page.getByRole('tab',{name:'Login History'}).click()
      const table = panel.getByRole('table',{name:'Successful sign-in history'})
      const latest = panel.getByRole('region',{name:'Latest successful sign-in'})
      const total = panel.getByRole('region',{name:'Total recorded sign-ins'})
      await expect(panel.getByRole('heading',{name:'Login History'})).toBeVisible()
      await expect(panel.getByText('Review successful sign-ins to your account.')).toBeVisible()
      await expect(panel.getByText('Sri Lanka time (UTC+05:30)')).toBeVisible()
      await expect(table.getByRole('columnheader')).toHaveText(['Date','Time','Status'])
      await expect(table.locator('time')).toHaveCount(10)
      await expect(table.locator('tbody tr').first().getByRole('cell')).toHaveText(['28 Dec 2026','02:58:07 PM','Successful'])
      await expect(table.locator('tbody tr').last().getByRole('cell')).toHaveText(['27 Dec 2026','08:58:07 PM','Successful'])
      await expect(table.locator('tbody tr').nth(7).getByRole('cell')).toHaveText(['28 Dec 2026','12:58:07 AM','Successful'])
      await expect(total).toContainText('11')
      await expect(latest).toContainText('28 Dec 2026 02:58:07 PM')
      await expect(panel.getByText('Showing 1\u201310 of 11 sign-ins')).toBeVisible()
      await expect(panel.getByRole('button',{name:'Previous page'})).toBeDisabled()
      for(const [width,height] of [[1366,768],[768,1024],[390,844]]){
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        expect(await table.evaluate(node=>node.scrollWidth<=node.parentElement!.clientWidth)).toBe(true)
      }
      await panel.getByRole('button',{name:'Next page'}).click()
      await expect(table.locator('time')).toHaveCount(1)
      await expect(table.getByRole('cell')).toHaveText(['27 Dec 2026','06:58:07 PM','Successful'])
      await expect(latest).toContainText('28 Dec 2026 02:58:07 PM')
      await expect(total).toContainText('11')
      await expect(panel.getByText('Showing 11\u201311 of 11 sign-ins')).toBeVisible()
      await expect(panel.getByRole('button',{name:'Next page'})).toBeDisabled()
      await panel.getByRole('button',{name:'Previous page'}).click()
      await expect(table.locator('time')).toHaveCount(10)
      expect(reads['/auth/login-history']).toBe(2)
      expect(writes).toHaveLength(0)
      return
    }
    if(flow==='security-states'){
      const mfa = page.getByRole('region',{name:'MFA enrollment'})
      await expect(mfa).toContainText('Unavailable')
      await page.getByRole('tab',{name:'Security Events'}).click()
      await expect(page.getByText('Loading alerts...')).toBeVisible()
      release()
      await page.getByRole('button',{name:'Retry alerts'}).click()
      await expect(page.getByText('No security alerts')).toBeVisible()
      return
    }
    if(flow==='alerts'){
      const tab = (name:string) => page.getByRole('tab',{name,exact:true})
      const panel = page.getByRole('tabpanel')
      const count = page.getByRole('region',{name:'Unread security alerts'})
      await expect(page.getByRole('region',{name:'MFA enrollment'})).toContainText('Not enrolled')
      await expect(count).toContainText('1')
      await expect(panel.getByText('Expires',{exact:false}).locator('time')).toHaveAttribute('datetime',expiresAt)
      await expect(page.getByRole('tab')).toHaveText(['Overview','Security Events','Login History','Active Sessions'])
      await expect(panel.locator('details, table')).toHaveCount(0)
      await expect(panel).not.toContainText(/Authentication and device policies|Read-only policy overview|Approved|Not defined yet|ID-14|Awaiting backend contract/i)
      await expect(panel.getByRole('region',{name:'Active sessions'})).toContainText('2')
      await expect(panel.getByRole('region',{name:'Last successful login'}).locator('time')).toHaveAttribute('datetime',expiresAt)
      await expect(panel.getByText('Started',{exact:false}).locator('time')).toHaveAttribute('datetime',startedAt)
      await expect(panel.getByRole('link',{name:'Manage active sessions'})).toHaveAttribute('href','/admin/device-sessions')
      await expect(panel.getByText('Password changed')).toHaveCount(0)
      await expect(panel.getByRole('button',{name:'Mark as read'})).toHaveCount(0)
      for(const [width,height] of [[1366,768],[768,1024],[390,844]]){
        await page.setViewportSize({width,height})
        await expect(panel.getByText('Account protection')).toBeVisible()
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        const cards = await panel.getByRole('region').evaluateAll(nodes =>
          nodes.slice(0,4).map(node => Math.round(node.getBoundingClientRect().top)))
        expect(cards).toHaveLength(4)
        expect(new Set(cards).size).toBe(width === 390 ? 4 : width === 768 ? 2 : 1)
      }
      await tab('Overview').focus()
      await page.keyboard.press('ArrowRight')
      await expect(tab('Security Events')).toHaveAttribute('aria-selected','true')
      await expect(panel.getByText('Password changed',{exact:true})).toBeVisible()
      await expect(panel.getByText('Unread',{exact:true})).toBeVisible()
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      expect(reads['/auth/security-alerts']).toBe(1)
      await expect(page.getByText('1 unread')).toBeVisible()
      await page.getByRole('button',{name:'Mark as read'}).click()
      await expect(page.getByText('0 unread')).toBeVisible()
      expect(writes).toEqual(['read'])
      await expect(panel.getByText('Read',{exact:true})).toBeVisible()
      await tab('Overview').click()
      await expect(count).toContainText('0')
      await tab('Login History').click()
      const history = panel.getByRole('table',{name:'Successful sign-in history'})
      await expect(history).toBeVisible()
      await expect(history.locator('time')).toHaveAttribute('datetime',expiresAt)
      await tab('Active Sessions').click()
      await expect(panel.getByRole('link',{name:'Manage active sessions'})).toHaveAttribute('href','/admin/device-sessions')
      await expect(panel.getByRole('button',{name:'Revoke session'})).toHaveCount(0)
      await expect(panel).not.toContainText(scope)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      expect(reads['/auth/sessions']).toBe(1)
      expect(reads['/auth/login-history']).toBe(1)
      expect(reads['/auth/security-alerts']).toBe(2)
      expect(reads['/auth/notification-preferences']).toBeUndefined()
      await tab('Overview').click()
      await expect(page.getByRole('region',{name:'Active sessions'})).toContainText('2')
      await panel.getByRole('link',{name:'Change password'}).click()
      await expect(page.getByRole('form',{name:'Change password'})).toBeVisible()
      await page.goBack()
      await panel.getByRole('link',{name:'Manage profile'}).click()
      await expect(page.getByRole('heading',{name:'My Profile'})).toBeVisible()
      expect(writes).toEqual(['read'])
      return
    }
    if(flow==='roles'){
      await expect(page).toHaveURL(/\/admin\/users$/)
      await expect(page.locator('a[href="/admin/roles"]')).toHaveCount(0)
      return
    }
    if(flow==='edit-self' || flow==='edit-inactive' || flow==='edit-protected'){
      await expect(page.getByRole('heading',{name:'Account identification'})).toBeVisible()
      if(flow==='edit-self') await expect(page.getByRole('link',{name:'My Profile'}).first()).toBeVisible()
      if(flow==='edit-inactive') await expect(page.getByText(/No editable fields/)).toBeVisible()
      if(flow==='edit-protected'){
        await expect(page.getByText('Administrator roles are protected.')).toBeVisible()
        await expect(page.getByLabel('Employee ID')).toBeVisible()
      } else {
        await expect(page.getByLabel('Employee ID')).toHaveCount(0)
        expect(reads['/accounts/'+accountId+'/staff']).toBeUndefined()
      }
      await expect(page.getByLabel('New role')).toHaveCount(0)
      expect(reads['/accounts/'+accountId+'/role']).toBeUndefined()
      expect(writes).toEqual([])
      return
    }
    if(flow==='edit-isolation'){
      await expect(page.getByText('E1',{exact:true})).toBeVisible()
      const staffPath='/accounts/'+target+'/staff'
      expect(reads[staffPath]).toBe(1)
      await page.getByRole('button',{name:/Account menu for Synthetic Administrator/}).first().click()
      await page.getByText('Sign Out',{exact:true}).first().click()
      await expect(page).toHaveURL(/\/login(\?|$)/)
      actor={...admin,id:'00000000-0000-4000-8000-000000000008',companyUserId:'USR-108'}
      employeeId='OTHER-STAFF'
      await page.getByRole('textbox',{name:'Company User ID'}).fill(actor.companyUserId)
      await page.getByLabel('Password',{exact:true}).fill('synthetic-password')
      await page.getByRole('button',{name:'Log In',exact:true}).click()
      await page.getByRole('textbox',{name:'Authentication code'}).fill('123456')
      await page.getByRole('button',{name:'Verify',exact:true}).click()
      await page.locator('a[href="/admin/users"]').first().click()
      await page.getByText('Directory Subject',{exact:true}).first().click()
      await expect(page.getByText('OTHER-STAFF',{exact:true})).toBeVisible()
      await expect(page.getByText('E1',{exact:true})).toHaveCount(0)
      expect(reads[staffPath]).toBe(2)
      expect(writes).toEqual([])
      return
    }
    if(['edit-staff','edit-role','edit-protected-role'].includes(flow)){
      const row=page.getByRole('row').filter({hasText:'Directory Subject'})
      if(flow==='edit-protected-role'){
        await expect(row.getByRole('button',{name:/Edit user/})).toBeDisabled()
        await page.getByText('Directory Subject',{exact:true}).first().click()
        await expect(page.getByText(/Administrator roles are protected/)).toBeVisible()
        await expect(page.getByRole('button',{name:'Edit user'})).toBeDisabled()
      } else {
        await expect(row.getByRole('link',{name:/Edit user/})).toHaveAttribute('href',detailPath+'/edit')
        await page.getByText('Directory Subject',{exact:true}).first().click()
        await page.getByRole('link',{name:'Edit user',exact:true}).click()
        await expect(page.getByRole('form',{name:flow==='edit-staff'?'Staff information':'Change role'})).toBeVisible()
        await expect(page.getByRole('form',{name:flow==='edit-role'?'Staff information':'Change role'})).toHaveCount(0)
      }
      if(flow!=='edit-staff')expect(reads['/accounts/'+target+'/staff']).toBeUndefined()
      if(flow!=='edit-role')expect(reads['/accounts/'+target+'/role']).toBeUndefined()
      expect(writes).toEqual([])
      return
    }
    if(flow==='edit-navigation'){
      await page.getByRole('button',{name:'Actions for Directory Subject'}).click()
      await expect(page.getByRole('menuitem',{name:'View details'})).toBeVisible()
      await expect(page.getByRole('menuitem',{name:'Manage scope'})).toBeVisible()
      await page.keyboard.press('Escape')
      await page.getByRole('link',{name:'Edit user: Directory Subject'}).click()
      await expect(page).toHaveURL(url(detailPath+'/edit'))
      const employee = page.getByLabel('Employee ID')
      await employee.fill('discard_me')
      const back = page.getByRole('link',{name:'Back to user details'})
      page.once('dialog',dialog=>dialog.dismiss())
      await back.click()
      await expect(employee).toHaveValue('discard_me')
      page.once('dialog',dialog=>dialog.accept())
      await back.click()
      await expect(page).toHaveURL(url(detailPath))
      await expect(page.getByText('Not assigned',{exact:true})).toBeVisible()
      await expect(page.getByText(/EST-201.*DIV-202/)).toBeVisible()
      await expect(page.getByText('No assignments',{exact:true})).toBeVisible()
      await expect(page.getByRole('form',{name:/Staff information|Change role/})).toHaveCount(0)
      await expect(page.getByLabel('Employee ID')).toHaveCount(0)
      await expect(page.getByLabel('New role')).toHaveCount(0)
      await expect(page.getByRole('button',{name:/Save staff details|Change role/})).toHaveCount(0)
      const edit = page.getByRole('link',{name:'Edit user',exact:true})
      await expect(edit).toHaveCount(1)
      for(const [width,height] of [[1366,768],[768,1024],[390,844]]){
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      await edit.click()
      await expect(page).toHaveURL(url(detailPath+'/edit'))
      await expect(employee).toHaveValue('')
      for(const [width,height] of [[390,844],[768,1024],[1366,768]]){
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      expect(writes).toEqual([])
      return
    }
    if(flow==='restricted'){
      await expect(page.getByText(/No editable fields/)).toBeVisible()
      await expect(page.getByLabel('Employee ID')).toHaveCount(0)
      await expect(page.getByLabel('New role')).toHaveCount(0)
      await page.getByRole('link',{name:'Back to user details'}).click()
      await expect(page.getByText('Restricted',{exact:true})).toBeVisible()
      await expect(page.getByRole('link',{name:'Edit user'})).toHaveCount(0)
      await expect(page.getByRole('button',{name:'Edit user'})).toBeDisabled()
      await expect(page.getByText(/You need staff or role management access/)).toBeVisible()
      expect(reads['/accounts/'+target+'/staff']).toBeUndefined()
      expect(reads['/accounts/'+target+'/role']).toBeUndefined()
      return
    }
    if(flow==='edit'||flow==='edit-conflict'){
      await expect(page.getByRole('heading',{name:'Assigned permissions'})).toHaveCount(0)
      await expect(page.getByText('USR-213',{exact:true})).toBeVisible()
      await expect(page.getByText('subject@example.invalid',{exact:true})).toBeVisible()
      await expect(page.getByRole('textbox',{name:/Company User ID|Full name|Registered email|Phone/})).toHaveCount(0)
      await expect(page.getByRole('option',{name:'Administrator'})).toHaveCount(0)
      await page.getByLabel('Employee ID').fill('invalid!')
      await page.getByLabel('Reason').first().fill('   ')
      await page.getByRole('button',{name:'Save staff details'}).click()
      expect(writes).toEqual([])
      await page.getByLabel('Employee ID').fill('EMP-23')
      await page.getByLabel('Reason').first().fill('Staff change')
      await page.getByRole('button',{name:'Save staff details'}).click()
      await expect.poll(()=>writes.length).toBe(1)
      expect(JSON.parse(writes[0])).toEqual({version:1,employeeId:'EMP-23',reason:'Staff change'})
      await expect(page.getByText('Staff details saved')).toBeVisible()
      await page.getByLabel('Reason').last().fill('Transfer')
      page.once('dialog',dialog=>dialog.dismiss())
      await page.getByRole('button',{name:'Change role'}).click()
      expect(writes).toHaveLength(1)
      page.once('dialog',dialog=>dialog.accept())
      await page.getByRole('button',{name:'Change role'}).click()
      await expect.poll(()=>writes.length).toBe(2)
      expect(JSON.parse(writes[1])).toEqual({version:1,role:'REPORTING_USER',reason:'Transfer'})
      if(flow==='edit-conflict'){
        await expect(page.getByText(/version conflict/)).toBeVisible()
        await expect(page.getByText('Staff details saved')).toBeVisible()
        await expect(page.getByLabel('Employee ID')).toHaveValue('EMP-23')
        expect(writes).toHaveLength(2)
        await page.getByLabel('Reason').last().fill('Reviewed transfer')
        page.once('dialog',dialog=>dialog.accept())
        await page.getByRole('button',{name:'Change role'}).click()
        await expect.poll(()=>writes.length).toBe(3)
        expect(JSON.parse(writes[2])).toEqual({version:2,role:'REPORTING_USER',reason:'Reviewed transfer'})
      }
      await expect(page.getByText('Role changed',{exact:true})).toBeVisible()
      await page.getByRole('link',{name:'Back to user details'}).click()
      await expect(page.getByText('EMP-23',{exact:true})).toBeVisible()
      await expect(page.getByText(/EST-201.*DIV-202/)).toBeVisible()
      await expect(page.getByText(/Reporting User/i).first()).toBeVisible()
      await page.getByRole('link',{name:'Back to users'}).click()
      await expect(page.getByRole('row').filter({hasText:'Directory Subject'})).toContainText(/Reporting User/i)
      return
    }
    if(['catalog','estate-view','division-view','division-list'].includes(flow)){
      const title=({'estate-view':'Synthetic Estate','division-view':'Test Division','division-list':'Division Management',catalog:'Estate Management'} as Record<string,string>)[flow]
      await expect(page.getByRole('heading',{name:title,exact:true}).first()).toBeVisible()
      await expect(page.getByText(flow.startsWith('division')?/DIV-023/:/EST-019/).first()).toBeVisible()
      for(const width of [1920,1440,1366,1024,768,390]){
        await page.setViewportSize({width,height:900})
        await page.evaluate(()=>document.fonts.ready)
        if(process.env.TL_CAPTURE && [1440,390].includes(width))
          await page.screenshot({path:'D:/TeaLeaf-Microservices/identity-feature-audit/'+process.env.TL_CAPTURE+'-'+flow+'-'+width+'.png',fullPage:true})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      await page.setViewportSize({width:1440,height:900})
      if(flow==='estate-view'||flow==='division-view'){
        await expect(page.getByText('Directory Subject').first()).toBeVisible()
        await expect(page.getByText('Recent observations')).toHaveCount(0)
      }
      if(flow==='division-view'){
        await page.getByRole('button',{name:'Edit division'}).click()
        for(const width of [1920,1440,1366,1024,768,390]){
          await page.setViewportSize({width,height:900})
          const modal=page.getByRole('dialog')
          await expect(modal).toBeVisible()
          expect(await modal.evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(width)
        }
        await page.getByLabel('Reason').fill('Check retirement')
        await page.getByLabel('Status',{exact:true}).selectOption('inactive')
        await page.getByRole('button',{name:'Save',exact:true}).click()
        await page.getByRole('button',{name:'Confirm status change'}).click()
        await expect(page.getByText(/Clearance could not be confirmed/)).toBeVisible()
        expect(writes).toEqual(['disable'])
      }
      if(flow==='estate-view'||flow==='division-view'){
        const estate=flow==='estate-view'
        if(estate) await page.getByRole('button',{name:'Edit estate'}).click()
        else await page.getByLabel('Status',{exact:true}).selectOption('active')
        await page.getByLabel(estate?'Estate name':'Division name').fill(estate?'Edited Estate':'Edited Division')
        await page.getByLabel('Reason').fill('Check supported edit')
        await page.getByRole('button',{name:'Save',exact:true}).click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        expect(writes).toEqual(estate?['estate-edit']:['disable','division-edit'])
      }
      if(flow!=='catalog') return
    }
    if(flow==='catalog'){
      await expect(page.getByText('EST-019',{exact:true})).toBeVisible()
      await page.getByRole('button',{name:'Add estate'}).click()
      await page.getByLabel('Estate name').fill('New Estate')
      await page.getByLabel('Region',{exact:false}).last().fill('Hill')
      await page.getByLabel('Reason').fill('Test creation')
      await page.getByRole('button',{name:'Save',exact:true}).click()
      await expect.poll(()=>writes).toEqual(['estate'])
      return
    }
    if(flow==='settings'){
      await page.getByLabel('Reason').fill('Test draft')
      await page.getByRole('button',{name:'Save draft'}).click()
      await expect.poll(()=>writes).toEqual(['draft'])
      return
    }
    if(flow==='assignments'){
      page.on('dialog',dialog=>dialog.accept())
      await page.getByLabel(/DIV-023/).check()
      await page.getByLabel('Assignment reason').fill('Test assignment')
      await page.getByRole('button',{name:'Save assignments'}).click()
      await expect.poll(()=>writes).toEqual(['pair'])
      return
    }
    if(flow==='audit'){
      await expect(page.getByText('Synthetic audit',{exact:true})).toBeVisible()
      await expect(page.getByText('12:58:07 AM')).toBeVisible()
      await page.getByRole('button',{name:'Next page'}).click()
      await expect(page.getByText('Account status set to active')).toBeVisible()
      await page.getByLabel('Search administrative audit log').fill('estate')
      await expect(page.getByText('Estate activity')).toBeVisible()
      await page.getByLabel('Search administrative audit log').fill('TEST-42')
      for(const label of ['Management permission granted','Management permission revoked'])
        await expect(page.getByText(label,{exact:true})).toBeVisible()
      for(const label of ['Ticket: TEST-42','identity.audit.read','Operator','Source: operator'])
        await expect(page.getByText(label,{exact:true})).toHaveCount(2)
      await expect(page.locator('body')).not.toContainText(/hidden-login|hidden-evidence|Reason:/)
      return
    }
    if(flow==='profile-email'){
      await page.getByText('Change email address',{exact:true}).click()
      await page.getByLabel('New email address').fill('updated@example.invalid')
      await page.getByLabel('Current password for email change').fill('synthetic-current')
      await page.getByRole('button',{name:'Send verification proofs'}).click()
      await page.getByLabel('Proof from current email').fill('a'.repeat(43))
      await page.getByLabel('Proof from new email').fill('b'.repeat(43))
      await page.getByRole('button',{name:'Confirm email change'}).click()
      await expect(page).toHaveURL(current => current.pathname === '/login')
      expect(writes).toEqual(['/auth/email-change/request email,password','/auth/email-change/confirm currentProof,proposedProof'])
      return
    }
    if(flow==='profile-password'){
      await page.getByText('Change password',{exact:true}).first().click()
      const form=page.getByRole('form',{name:'Change password'})
      await form.getByLabel('Current password',{exact:true}).fill('synthetic-current')
      await form.getByLabel('New password',{exact:true}).fill('synthetic-next-password')
      await form.getByLabel('Confirm password',{exact:true}).fill('synthetic-next-password')
      await form.getByRole('button',{name:'Update password'}).click()
      await expect(page).toHaveURL(current => current.pathname === '/login')
      expect(writes).toEqual(['/auth/password/change currentPassword,newPassword'])
      return
    }
    if(flow==='preferences'){
      await expect(page.getByText('manager@example.invalid',{exact:true})).toBeVisible()
      await expect(page.getByText(admin.companyUserId,{exact:true}).first()).toBeVisible()
      await expect(page.getByRole('textbox',{name:'Full name',exact:true})).toHaveValue(admin.fullName)
      await expect(page.getByRole('textbox',{name:'Phone',exact:true})).toHaveValue('0771234567')
      await expect(page.getByText(/identity\.users\.manage|Signed in .*GMT|Account permissions|None assigned|Your active sessions|Security & access alerts/)).toHaveCount(0)
      await expect(page.getByRole('heading',{name:'Login History'})).toHaveCount(0)
      for(const [width,height] of [[1366,768],[768,1024],[390,844]]){
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      await expect(page.getByText(/Weekly summary email|Review escalations|Device session alerts/)).toHaveCount(0)
      await expect(page.getByRole('button',{name:'Save details'})).toBeDisabled()
      expect(reads['/auth/notification-preferences']).toBeUndefined()
      await page.getByRole('textbox',{name:'Full name',exact:true}).fill('Revised Name')
      await page.getByRole('button',{name:'Save details'}).click()
      await expect(page.getByText('Profile updated')).toBeVisible()
      await expect(page.getByRole('heading',{name:'Revised Name'})).toBeVisible()
      expect(JSON.parse(writes[0])).toEqual({version:1,fullName:'Revised Name',preferredLanguage:'en',phone:'0771234567'})
      for(const endpoint of ['login-history','security-history','security-alerts','sessions'])expect(reads['/auth/'+endpoint]).toBeUndefined()
      await page.getByRole('link',{name:'Security Center',exact:true}).last().click()
      await expect(page).toHaveURL(url('/admin/security'))
      return
    }
    if(flow==='sessions'){
      await expect(page.getByText('Current session',{exact:true})).toBeVisible()
      await expect(page.getByText('Expires',{exact:false}).first().locator('time')).toHaveAttribute('datetime',expiresAt)
      page.once('dialog',dialog=>dialog.dismiss())
      await page.getByRole('button',{name:'Revoke session',exact:true}).click()
      expect(writes).toEqual([])
      page.once('dialog',dialog=>dialog.accept())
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
    await page.getByRole('button',{name:'Revoke all sessions'}).click()
    await expect(page.getByText('Session revocation accepted.')).toBeVisible()
    await expect(page.getByRole('button',{name:'Load grants'})).toHaveCount(0)
    await page.getByRole('tab',{name:/Scope/}).click()
    await page.getByRole('link',{name:'Manage scopes'}).click()
    await expect(page.getByRole('heading',{name:'User Scope Assignment'})).toBeVisible()
    await expect(page.getByText('USR-213',{exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:'Suspend'})).toHaveCount(0)
    await page.getByRole('button',{name:'Load grants'}).click()
    await expect(page.getByLabel('Assigned estate / division')).toBeVisible()
    await expect(page.getByLabel('Estate UUID')).toHaveCount(0)
    await page.getByRole('button',{name:'Add to draft'}).click()
    await page.getByRole('button',{name:'Save grant set'}).click()
    await expect(page.getByText(/Review permissions saved/)).toBeVisible()
    expect(writes).toEqual(['suspended','active','revoke','grant'])
  })
}
