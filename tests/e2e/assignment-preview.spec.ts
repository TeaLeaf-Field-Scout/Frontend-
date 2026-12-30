import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const dashboard = '/dev/reviews/dashboard'
const list = '/dev/reviews/assignments'
const history = '/dev/reviews/history'
const detail = `${list}/ASG-M02-DEMO%2Fdrainage%3Aridge`

async function openSidebar(page: Page, mobile: boolean) {
  if (mobile) {
    await page.getByRole('button', { name: 'Open navigation' }).press('Enter')
    return page.getByRole('dialog', { name: 'Navigation' }).getByRole('navigation', { name: 'Main' })
  }
  return page.getByRole('navigation', { name: 'Main' })
}

async function selectFilter(page: Page, label: string, option: string) {
  const trigger = page.getByRole('combobox', { name: new RegExp(`^${label}:`) })
  await trigger.press('Enter')
  const options = page.getByRole('listbox', { name: label }).getByRole('option')
  await expect(options.filter({ hasText: option })).toHaveCount(1)
  const index = (await options.allTextContents()).indexOf(option)
  expect(index).toBeGreaterThanOrEqual(0)
  await trigger.press('Home')
  for (let i = 0; i < index; i++) await trigger.press('ArrowDown')
  await trigger.press('Enter')
}

for (const width of [320, 1280]) {
  test(`navigates and restores the Assignment List and Details at ${width}px`, async ({ page }) => {
    const mobile = width === 320
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(dashboard))
    const sidebar = await openSidebar(page, mobile)
    await expect(sidebar.getByRole('link')).toHaveText([
      'Dashboard', 'Fieldwork Assignments', 'Observation Review', 'Corrections', 'Expert Referrals', 'Quarantine', 'Decision History',
    ])
    await sidebar.getByRole('link', { name: 'Fieldwork Assignments' }).press('Enter')
    await expect(page).toHaveURL(appURL(list))
    const listHeading = page.getByRole('heading', { name: 'Fieldwork Assignments' })
    await expect(listHeading).toBeVisible()
    const listNav = await openSidebar(page, mobile)
    await expect(listNav.getByRole('link', { name: 'Fieldwork Assignments' })).toHaveAttribute('aria-current', 'page')
    if (mobile) {
      await page.keyboard.press('Escape')
      await expect(listNav).toBeHidden()
    }
    await expect(page.getByText('Development Preview — Fixture Data')).toBeVisible()
    const table = page.getByRole('table', { name: 'Fieldwork assignments' })
    await expect(table.getByRole('columnheader')).toHaveText(['Assignment', 'Division', 'Status'])
    await expect(table.getByText(/CROSSED|EXCLUDED|crossed|outside/)).toHaveCount(0)
    await expect(table.getByText('ASG-0008')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const search = page.getByRole('searchbox', { name: 'Search assignments' })
    await search.pressSequentially('Clear')
    await selectFilter(page, 'Type', 'Task')
    await selectFilter(page, 'Division', 'ridge Upper Ridge (demo-hill)')
    await selectFilter(page, 'Field worker', 'Demo Worker Alder')
    await page.getByRole('tab', { name: 'Done 1' }).press('Enter')
    const filters = new URLSearchParams({
      status: 'submitted', q: 'Clear', type: 'task', division: JSON.stringify(['demo-hill', 'ridge']), worker: JSON.stringify('demo-worker-alder'),
    }).toString()
    const filteredList = `${list}?${filters}`
    await expect(page).toHaveURL(appURL(filteredList))
    const link = table.getByRole('link', { name: 'ASG-0009', exact: true })
    await expect(link).toHaveAttribute('href', `${detail}?${filters}`)
    await link.press('Enter')

    const detailsHeading = page.getByRole('heading', { name: 'ASG-0009 · Clear the ridge drainage channels' })
    await expect(detailsHeading).toBeVisible()
    await expect(page.getByRole('list', { name: 'Recorded assignment activity' })).toContainText('Demo worker submitted the task record.')
    await expect(page.getByRole('link', { name: 'Back to Fieldwork Assignments' })).toHaveAttribute('href', filteredList)
    const detailsNav = await openSidebar(page, mobile)
    await expect(detailsNav.getByRole('link', { name: 'Fieldwork Assignments' })).toHaveAttribute('aria-current', 'page')
    if (mobile) {
      await page.keyboard.press('Escape')
      await expect(detailsNav).toBeHidden()
    }
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.goBack()
    await expect(page).toHaveURL(appURL(filteredList))
    await expect(search).toHaveValue('Clear')
    await expect(page.getByRole('tab', { name: 'Done 1' })).toHaveAttribute('aria-selected', 'true')
    await page.goForward()
    await expect(detailsHeading).toBeVisible()
    await page.reload()
    await expect(detailsHeading).toBeVisible()
    await page.getByRole('link', { name: 'Back to Fieldwork Assignments' }).press('Enter')
    await expect(page).toHaveURL(appURL(filteredList))
    await expect(page.getByRole('combobox', { name: 'Field worker: Demo Worker Alder' })).toBeVisible()
    await page.getByRole('button', { name: 'Reset filters' }).press('Enter')
    await expect(page).toHaveURL(appURL(`${list}?status=submitted`))
    await expect(search).toHaveValue('')
  })
}

test('links the dashboard and shows Observation History and Assignment History together on Decision History', async ({ page }) => {
  await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + `
      const archived = dashboardWorkspace.observations.find(({ id }) => id === 'OBS-032');
      archived.archivedAt = '2026-10-20T09:00:00+05:30';
    ` })
  })
  await page.goto(appURL(dashboard))
  await page.getByRole('main').getByRole('link', { name: 'Fieldwork Assignments' }).click()
  await expect(page.getByRole('heading', { name: 'Fieldwork Assignments' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decision History' }).click()
  await expect(page).toHaveURL(appURL(history))
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decision History' }))
    .toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('table')).toHaveCount(2)
  await expect(page.getByRole('link', { name: /View Assignment History/i })).toHaveCount(0)
  const table = page.getByRole('table', { name: 'Assignment history' })
  await expect(table.getByRole('row').nth(1)).toContainText('ASG-0013')
  await expect(table.getByRole('link', { name: 'ASG-0008' })).toBeVisible()
  await expect(table.getByText(/CROSSED|EXCLUDED|crossed|outside/i)).toHaveCount(0)
  const recent = table.getByRole('link', { name: 'ASG-0013' })
  await recent.press('Enter')
  await expect(page).toHaveURL(appURL(`${list}/ASG-M02-DEMO%2Frecent?from=history`))
  await page.reload()
  await expect(page.getByRole('heading', { name: /Completed valley work/ })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Decision History' }).click()
  await expect(page).toHaveURL(appURL(history))
  const obsTable = page.getByRole('table', { name: 'Observation history' })
  await expect(obsTable.getByRole('row')).toHaveCount(12)
  await obsTable.getByRole('link', { name: 'OBS-032' }).first().press('Enter')
  await expect(page.getByRole('heading', { name: /^Observation Review ·/ })).toBeVisible()
  await page.getByRole('link', { name: 'Back to History', exact: true }).click()
  await expect(page).toHaveURL(appURL(history))
})

test('shows the same unavailable view for unknown, scoped-out and malformed Assignment URLs', async ({ page }) => {
  for (const id of ['missing', 'ASG-M02-DEMO%2Foutside', 'ASG-M02-DEMO%2Fcrossed', 'ASG-M02-DEMO%252Fdrainage%3Aridge', 'new']) {
    await page.goto(appURL(`${list}/${id}`))
    await expect(page.getByRole('heading', { name: 'Assignment Details', exact: true })).toBeVisible()
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Fieldwork Assignments' })).toHaveAttribute('href', list)
    await expect(page.getByRole('heading', { name: 'Activity' })).toHaveCount(0)
  }
  await page.evaluate((path) => {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, `${list}/%ZZ`)
  await expect(page.getByText('Assignment unavailable')).toBeVisible()
  await page.goto(appURL(`${detail}/edit`))
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})
