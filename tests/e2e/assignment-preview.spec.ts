import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const dashboard = '/dev/reviews/dashboard'
const list = '/dev/reviews/assignments'
const history = '/dev/reviews/history'
const assignmentHistory = `${history}?section=assignments`
const task = 'ASG-M02-DEMO/drainage:ridge'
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
    await expect(table.getByRole('columnheader')).toHaveText(['Assignment', 'Division', 'Field worker', 'Due', 'Status'])
    await expect(table.getByText(/CROSSED|EXCLUDED|crossed|outside/)).toHaveCount(0)
    await expect(table.getByText('DEMO-FIELDWORK:ARCHIVED')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'New Assignment', exact: true })).toBeVisible()
    await expect(page.getByText('Demo data', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Draft creation and editing use synthetic options. Changes are temporary. No assignments are saved or dispatched.')).toBeVisible()
    await expect(page.getByText('Enforcement is unavailable in this preview.')).toBeVisible()
    await expect(table.getByText('Restricted Operations', { exact: true }).first()).toBeVisible()
    await expect(table.getByRole('link', { name: task, exact: true })).toBeVisible()
    const taskRow = table.getByRole('row').filter({ has: page.getByRole('link', { name: task, exact: true }) })
    await expect(taskRow.getByText('Clear the ridge drainage channels', { exact: true })).toBeVisible()
    const date = taskRow.getByText('17 Dec 2026', { exact: true })
    await expect(date).toBeVisible()
    expect(await date.evaluate((node) => getComputedStyle(node).whiteSpace)).toBe('nowrap')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const scrollArea = page.getByRole('region', { name: 'Fieldwork assignments scroll area' })
    await scrollArea.focus()
    await expect(scrollArea).toBeFocused()
    expect(await scrollArea.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe('solid')
    if (mobile) expect(await scrollArea.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
    await page.getByRole('tab', { name: 'All 16' }).press('End')
    const lastTab = page.getByRole('tab', { name: 'Reassigned 1' })
    await expect(lastTab).toBeFocused()
    await expect(lastTab).toBeInViewport()
    await expect(lastTab).toHaveAttribute('aria-selected', 'true')
    expect(await lastTab.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe('solid')
    await lastTab.press('Home')
    await expect(page.getByRole('tab', { name: 'All 16' })).toBeFocused()
    await expect(page).toHaveURL(appURL(list))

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
    const link = table.getByRole('link', { name: task, exact: true })
    await expect(link).toHaveAttribute('href', `${detail}?${filters}`)
    await link.press('Enter')

    const detailsHeading = page.getByRole('heading', { name: `${task} · Clear the ridge drainage channels` })
    await expect(detailsHeading).toBeVisible()
    await expect(page.getByText(/Illustrative lifecycle stages/)).toBeVisible()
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

test('links the dashboard and preserves both history tables and their detail return contexts', async ({ page }) => {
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
  await expect(page.getByRole('heading', { level: 2, name: 'Observation History' })).toBeVisible()
  const observations = page.getByRole('table', { name: 'Observation History' })
  await expect(observations).toBeVisible()
  await expect(page.getByRole('table', { name: 'Archived observations' })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('table')).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'View Assignment History' })).toHaveCount(0)
  await expect(page.getByRole('table', { name: 'Completed assignments' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decision History' }))
    .toHaveAttribute('aria-current', 'page')
  const table = page.getByRole('table', { name: 'Completed assignments' })
  await expect(table.getByRole('row').nth(1)).toContainText('ASG-M02-DEMO/recent')
  await expect(table.getByRole('link', { name: 'DEMO-FIELDWORK:ARCHIVED' })).toBeVisible()
  await expect(table.getByText(/CROSSED|EXCLUDED|crossed|outside|cancelled/i)).toHaveCount(0)
  const recent = table.getByRole('link', { name: 'ASG-M02-DEMO/recent' })
  await recent.press('Enter')
  await expect(page).toHaveURL(appURL(`${list}/ASG-M02-DEMO%2Frecent?from=history`))
  await page.reload()
  await expect(page.getByRole('heading', { name: /Completed valley work/ })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Assignment History' }).click()
  await expect(page).toHaveURL(appURL(assignmentHistory))
  await expect(page.getByRole('region', { name: 'Assignment History', exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: 'Assignment History', exact: true })).toBeInViewport()
  await expect(observations.getByRole('row')).toHaveCount(12)
  await expect(observations.getByRole('link', { name: 'OBS-032', exact: true })).toHaveCount(2)
  const archived = observations.getByRole('row').filter({ has: page.getByText('Archived observation', { exact: true }) })
  await expect(archived).toHaveCount(1)
  await archived.getByRole('link', { name: 'OBS-032' }).press('Enter')
  await expect(page.getByRole('heading', { name: /^Observation Review ·/ })).toBeVisible()
  await page.getByRole('link', { name: 'Back to History', exact: true }).click()
  await expect(page).toHaveURL(appURL(history))
  await page.goto(appURL(`${history}?section=assignments&section=assignments`))
  await expect(observations).toBeVisible()
  await expect(table).toBeVisible()
  await expect(page.getByRole('region', { name: 'Assignment History', exact: true })).not.toBeFocused()

  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto(appURL(assignmentHistory))
  await expect(observations).toBeVisible()
  const selectedRegion = page.getByRole('region', { name: 'Assignment History', exact: true })
  await expect(selectedRegion).toBeFocused()
  await expect(selectedRegion).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Assignment History', exact: true })).toBeInViewport()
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
