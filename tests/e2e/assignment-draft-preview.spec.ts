import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const listPath = '/dev/reviews/assignments'
const draftPath = `${listPath}/draft/new`
const draftHeading = 'Assignment Draft Preview'

for (const width of [320, 1280]) {
  test(`validates a transient scoped assignment and restores the list at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const filters = '?status=submitted&q=Clear&type=task'
    await page.goto(appURL(listPath + filters))
    const search = page.getByRole('searchbox', { name: 'Search assignments' })
    await expect(search).toHaveValue('Clear')
    await page.getByRole('link', { name: 'New Assignment' }).press('Enter')
    await expect(page).toHaveURL(appURL(draftPath + filters))
    await expect(page.getByRole('heading', { name: draftHeading })).toBeVisible()

    const sidebar = width === 320
      ? page.getByRole('dialog', { name: 'Navigation' }).getByRole('navigation', { name: 'Main' })
      : page.getByRole('navigation', { name: 'Main' })
    if (width === 320) await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(sidebar.getByRole('link', { name: 'Fieldwork Assignments' })).toHaveAttribute('aria-current', 'page')
    if (width === 320) await page.keyboard.press('Escape')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const dataRequests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || request.method() !== 'GET') {
        dataRequests.push(request.url())
      }
    })
    await expect(page.getByRole('heading', { name: 'Inspection observation guidance' })).toBeVisible()
    const validate = page.getByRole('button', { name: 'Validate draft preview' })
    await validate.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toBeFocused()
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveAccessibleDescription('Enter a title.')

    await page.getByLabel('Assignment type').selectOption('task')
    await page.getByLabel('Task category').selectOption('TPL-FERT')
    await expect(page.getByLabel('Task input 1 name')).toHaveValue('Fertilizer product')
    await page.getByLabel('Task category').selectOption('TPL-DRAIN')
    await expect(page.getByLabel('Task input 1 name')).toHaveValue('Drain length cleared (m)')
    const estate = page.getByRole('combobox', { name: 'Estate', exact: true })
    const division = page.getByRole('combobox', { name: 'Division', exact: true })
    const worker = page.getByLabel('Field worker (optional)')
    await expect(estate.getByRole('option', { name: 'Draft Demo Outside Estate' })).toHaveCount(0)
    await estate.selectOption('demo-hill')
    await expect(division.getByRole('option', { name: 'Draft Demo Crossed Division' })).toHaveCount(0)
    await division.selectOption('ridge')
    await worker.selectOption('draft-demo-worker-alder')
    await division.selectOption('nursery')
    await expect(worker).toHaveValue('')
    await worker.selectOption('draft-demo-worker-fern')
    await estate.selectOption('demo-creek')
    await expect(division).toHaveValue('')
    await expect(worker).toHaveValue('')
    await division.selectOption('trial')
    await expect(worker).toBeDisabled()
    await expect(worker).toHaveAccessibleDescription('No synthetic workers are available for this estate and division.')
    await page.getByLabel('Priority').selectOption('High')
    await page.getByLabel('Due date').fill('2028-02-29')
    await validate.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Preview validation passed.' })).toBeVisible()
    expect(dataRequests).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.reload()
    await expect(page.getByRole('heading', { name: draftHeading })).toBeVisible()
    await expect(page.getByLabel('Assignment type')).toHaveValue('inspection')
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('')
    await expect(estate).toHaveValue('')
    await expect(page.getByText('Preview validation passed.', { exact: false })).toHaveCount(0)
    await page.goBack()
    await expect(page).toHaveURL(appURL(listPath + filters))
    await expect(search).toHaveValue('Clear')
    await page.goForward()
    await expect(page.getByRole('heading', { name: draftHeading })).toBeVisible()
    await page.getByRole('link', { name: 'Return to Assignment List' }).press('Enter')
    await expect(page).toHaveURL(appURL(listPath + filters))
    await expect(page.getByRole('tab', { name: 'Done 2' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('link', { name: 'ASG-M02-DEMO/drainage:ridge' })).toBeVisible()
  })
}

test('keeps the static form path distinct from literal new and an encoded slash identity', async ({ page }) => {
  await page.route('**/src/features/review/assignment/testing/assignmentReadFixture.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + `
      const reference = assignmentReadFixture.assignments.find(({ id }) => id === detailFixtureIds.task);
      assignmentReadFixture.assignments.push(
        { ...reference, id: 'new', title: 'Literal new assignment' },
        { ...reference, id: 'draft/new', title: 'Encoded slash assignment' },
      );
    ` })
  })
  await page.goto(appURL(draftPath))
  await expect(page.getByRole('heading', { name: draftHeading })).toBeVisible()
  await page.getByRole('link', { name: 'Return to Assignment List' }).click()
  const table = page.getByRole('table', { name: 'Fieldwork assignments' })
  await table.getByRole('link', { name: 'new', exact: true }).click()
  await expect(page).toHaveURL(appURL(`${listPath}/new`))
  await expect(page.getByRole('heading', { name: /Literal new assignment/ })).toBeVisible()
  await page.goBack()
  await table.getByRole('link', { name: 'draft/new', exact: true }).click()
  await expect(page).toHaveURL(appURL(`${listPath}/draft%2Fnew`))
  await expect(page.getByRole('heading', { name: /Encoded slash assignment/ })).toBeVisible()
  await page.goto(appURL('/dev/reviews/history?section=assignments'))
  await expect(page.getByRole('table', { name: 'Completed assignments' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Observation History' })).toBeVisible()
})
