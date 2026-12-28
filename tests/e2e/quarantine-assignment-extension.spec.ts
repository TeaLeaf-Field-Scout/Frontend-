import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const list = '/dev/reviews/division-quarantine'
const quarantineId = 'DQ-EXTENSION-LONG-RECORDED-IDENTIFIER-01234567890123456789'
const detail = `${list}/${quarantineId}`
const assignmentId = 'ASG-A06-DEMO/inspection:ridge'
const estate = { id: 'demo-hill', name: 'Demo Hill Estate' }
const division = { id: 'ridge', name: 'Upper Ridge', estateId: estate.id, operationalStatus: 'restricted' }
const record = {
  id: quarantineId, estate, division, observationId: 'OBS-EXTENSION', caseId: null, referralId: null,
  disease: null, severity: null, reason: 'Recorded test quarantine reason', policy: 'Restricted Operations',
  status: 'Active', release: null, operationalStatus: 'restricted', initiatedBy: 'Fixture actor', initiatedAt: '2026-12-12T06:00:00Z',
  diagnosis: null, assignments: [
    { id: assignmentId, title: 'Inspect upper ridge leaves', status: 'draft', fieldWorker: null },
    { id: 'ASG-EXTENSION-SUMMARY', title: 'Recorded related inspection', status: 'assigned', fieldWorker: 'Fixture worker' },
    { id: 'ASG-A06-DEMO/task:valley', title: 'Cross-pair link excluded', status: 'draft', fieldWorker: null },
    { id: 'ASG-EXTENSION-DUPLICATE', title: 'Duplicate link excluded', status: 'assigned', fieldWorker: null },
    { id: 'ASG-EXTENSION-DUPLICATE', title: 'Duplicate link excluded', status: 'assigned', fieldWorker: null },
  ], history: [{ id: 'H-EXTENSION', event: 'Quarantine recorded', at: '2026-12-12T06:00:00Z', by: 'Fixture actor', note: 'Recorded test history' }],
}
const released = { ...record, id: 'DQ-EXTENSION-RELEASED', status: 'Released', assignments: [], history: [],
  release: { at: '2026-12-14', by: 'Fixture actor', reason: 'Recorded release reason' } }
const outOfScope = { ...record, id: 'DQ-EXTENSION-OUTSIDE', estate: { id: 'outside', name: 'Outside estate' }, assignments: [] }
const duplicate = { ...record, id: 'DQ-EXTENSION-DUPLICATE', assignments: [] }
const fixture = { estates: [estate], divisions: [division], divisionQuarantines: [record, released, outOfScope, duplicate, duplicate] }

for (const width of [320, 375, 390, 768, 1024, 1280, 1440]) {
  test(`renders all four quarantine extension surfaces at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    const requests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) requests.push(request.url())
    })
    await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: `${await response.text()}\nObject.assign(dashboardWorkspace, ${JSON.stringify(fixture)});` })
    })
    const noOverflow = async () => {
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    const capture = async (name: string) => {
      await noOverflow()
      if (name !== 'release-confirmation') await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: name !== 'release-confirmation', animations: 'disabled' })
    }
    await page.goto(appURL(list))
    const storage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    const link = page.getByRole('link', { name: quarantineId, exact: true })
    await expect(link).toBeVisible()
    await expect(page.getByText('DQ-EXTENSION-OUTSIDE')).toHaveCount(0)
    await expect(page.getByText('DQ-EXTENSION-DUPLICATE')).toHaveCount(0)
    await capture('operational-list')
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(appURL(detail))
    await expect(page.getByRole('heading', { name: `Division Quarantine ${quarantineId}` })).toBeVisible()
    await expect(page.getByText(record.reason)).toBeVisible()
    await expect(page.getByText('Recorded test history', { exact: false })).toBeVisible()
    await expect(page.getByText('Cross-pair link excluded')).toHaveCount(0)
    await expect(page.getByText('Duplicate link excluded')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByText(quarantineId)).toHaveAttribute('aria-current', 'page')
    await capture('quarantine-details')
    const release = page.getByRole('button', { name: 'Release Division' })
    await release.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Release this division?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Confirm Release' })).toBeVisible()
    await expect(dialog.getByLabel('Reason for release')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(dialog.getByRole('button', { name: 'Confirm Release' })).toBeFocused()
    await capture('release-confirmation')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(release).toBeFocused()
    await release.click()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(release).toBeFocused()
    await expect(page.getByText(/division released successfully|quarantine released successfully/i)).toHaveCount(0)
    await page.getByRole('link', { name: 'Create Quarantine Assignment' }).click()
    await expect(page.getByRole('heading', { name: 'Create Quarantine Assignment' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Estate', exact: true })).toHaveValue(estate.id)
    await expect(page.getByRole('combobox', { name: 'Estate', exact: true })).toBeDisabled()
    await expect(page.getByRole('combobox', { name: 'Division', exact: true })).toHaveValue(division.id)
    await expect(page.getByRole('combobox', { name: 'Division', exact: true })).toBeDisabled()
    await capture('assignment-form')
    await page.getByRole('link', { name: 'Back to Division Quarantine' }).click()
    await expect(page).toHaveURL(appURL(detail))
    await page.getByRole('link', { name: /^ASG-/ }).first().click()
    await expect(page.getByText('Synthetic inspection draft recorded.')).toBeVisible()
    await capture('linked-assignment-details')
    await page.goBack()
    await expect(page).toHaveURL(appURL(detail))
    await page.getByRole('link', { name: 'Back to Division Operational Quarantine' }).click()
    await expect(page).toHaveURL(appURL(list))
    await page.getByRole('link', { name: released.id }).click()
    await expect(page.getByText('Recorded release reason')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Release Division' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Create Quarantine Assignment' })).toHaveCount(0)
    await page.goto(appURL(`${list}/${released.id}/assignments/new`))
    await expect(page.getByText(/has been released/i)).toBeVisible()
    for (const path of [`${list}/DQ-MISSING`, `${list}/${duplicate.id}`, `${list}/${outOfScope.id}`]) {
      await page.goto(appURL(path))
      await expect(page.getByRole('heading', { name: 'Division quarantine unavailable' })).toBeVisible()
    }
    await capture('unavailable-record')
    expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(storage)
    expect(requests).toEqual([])
    await page.goto(appURL(detail))
    await expect(page.getByText('Active', { exact: true })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Quarantine assignments' }).getByRole('row')).toHaveCount(3)
  })
}
