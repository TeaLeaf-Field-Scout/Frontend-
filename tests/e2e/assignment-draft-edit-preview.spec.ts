import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const list = '/dev/reviews/assignments'
const draft = `${list}/draft`
const history = '/dev/reviews/history?section=assignments'
const taskId = 'ASG-A06-DEMO/task:valley'
const inspectionId = 'ASG-A06-DEMO/inspection:ridge'
const taskTitle = 'Check the lower valley drains'
const heading = 'Assignment Draft Edit Preview'
const details = (id: string) => `${list}/${encodeURIComponent(id)}`
const edit = (id: string) => `${draft}/${encodeURIComponent(id)}/edit`

for (const width of [320, 1280]) {
  test(`previews a recorded Draft and discards local changes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const filters = '?status=draft&q=lower+valley&type=task'
    await page.goto(appURL(list + filters))
    const search = page.getByRole('searchbox', { name: 'Search assignments' })
    await expect(search).toHaveValue('lower valley')
    await expect(page.getByRole('tab', { name: 'Draft 1' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('link', { name: taskId }).press('Enter')
    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await page.getByRole('link', { name: 'Preview draft edits' }).press('Enter')
    await expect(page).toHaveURL(appURL(edit(taskId) + filters))
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    const title = page.getByRole('textbox', { name: 'Title', exact: true })
    const estate = page.getByRole('combobox', { name: 'Estate', exact: true })
    const division = page.getByRole('combobox', { name: 'Division', exact: true })
    const worker = page.getByRole('combobox', { name: 'Field worker (optional)' })
    await expect(title).toHaveValue(taskTitle)
    await expect(page.getByRole('textbox', { name: 'Supervisor instructions' })).toHaveValue('Check the lower valley drains and record the sections cleared.')
    await expect(page.getByLabel('Due date')).toHaveValue('2026-12-22')
    await expect(page.getByRole('combobox', { name: 'Priority' })).toHaveValue('High')
    await expect(page.getByRole('combobox', { name: 'Assignment type' })).toBeDisabled()
    await expect(page.getByRole('combobox', { name: 'Task category' })).toHaveValue('TPL-DRAIN')
    await expect(page.getByRole('combobox', { name: 'Task category' })).toBeDisabled()
    await expect(estate).toHaveValue('demo-creek')
    await expect(division).toHaveValue('valley')
    await expect(worker).toHaveValue('draft-demo-worker-sedge')
    await expect(page.getByRole('textbox', { name: 'Task input 1 name' })).toHaveValue('Sections cleared')

    const sidebar = width === 320
      ? page.getByRole('dialog', { name: 'Navigation' }).getByRole('navigation', { name: 'Main' })
      : page.getByRole('navigation', { name: 'Main' })
    if (width === 320) await page.getByRole('button', { name: 'Open navigation' }).press('Enter')
    await expect(sidebar.getByRole('link', { name: 'Fieldwork Assignments' })).toHaveAttribute('aria-current', 'page')
    if (width === 320) await page.keyboard.press('Escape')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const dataRequests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || request.method() !== 'GET') dataRequests.push(request.url())
    })
    const validate = page.getByRole('button', { name: 'Validate draft preview' })
    await title.fill('')
    await validate.press('Enter')
    await expect(title).toBeFocused()
    await expect(title).toHaveAccessibleDescription('Enter a title.')
    await title.fill('Transient valley changes')
    await estate.selectOption('demo-hill')
    await expect(division).toHaveValue('')
    await expect(worker).toHaveValue('')
    await division.selectOption('ridge')
    await expect(worker.getByRole('option', { name: 'Demo Worker Sedge' })).toHaveCount(0)
    await worker.selectOption('draft-demo-worker-alder')
    await validate.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Preview validation passed.' })).toBeVisible()
    expect(dataRequests).toEqual([])

    await page.reload()
    await expect(title).toHaveValue(taskTitle)
    await expect(worker).toHaveValue('draft-demo-worker-sedge')
    await expect(page.getByText('Preview validation passed.', { exact: false })).toHaveCount(0)
    await title.fill('Discard this edit')
    await page.getByRole('link', { name: 'Discard changes and return to Assignment Details' }).press('Enter')
    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await expect(page.getByRole('heading', { name: `${taskId} · ${taskTitle}` })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Recorded assignment activity' })).toHaveText('Synthetic drainage draft recorded.')
    await page.goBack()
    await expect(title).toHaveValue(taskTitle)
    await page.goForward()
    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await page.getByRole('link', { name: 'Back to Fieldwork Assignments' }).press('Enter')
    await expect(page).toHaveURL(appURL(list + filters))
    await expect(search).toHaveValue('lower valley')
    await expect(page.getByRole('link', { name: taskId })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Draft 1' })).toHaveAttribute('aria-selected', 'true')
  })
}

test('opens the recorded Inspection directly and preserves History context', async ({ page }) => {
  await page.goto(appURL(edit(inspectionId) + '?from=history'))
  await expect(page.getByRole('heading', { name: 'Inspection observation guidance' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Inspect upper ridge leaves')
  await expect(page.getByRole('combobox', { name: 'Field worker (optional)' })).toHaveValue('')
  await page.getByRole('link', { name: 'Back to Assignment Details' }).press('Enter')
  await expect(page).toHaveURL(appURL(details(inspectionId) + '?from=history'))
  await page.getByRole('link', { name: 'Back to Assignment History' }).press('Enter')
  await expect(page).toHaveURL(appURL(history))
  await expect(page.getByRole('table', { name: 'Completed assignments' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Observation History' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Completed assignments' }).getByText(inspectionId)).toHaveCount(0)
})

test('withholds edit entries and masks direct edit requests for non-Draft records', async ({ page }) => {
  const nonDraftIds = ['ASG-M02-DEMO/drainage:ridge', 'ASG-M02-DEMO/drainage:sibling', 'ASG-M02-DEMO/inspection:valley',
    'ASG-M02-DEMO/recent', 'ASG-M02-DEMO/cancelled']
  for (const id of nonDraftIds) {
    await page.goto(appURL(details(id)))
    await expect(page.getByRole('link', { name: 'Preview draft edits' })).toHaveCount(0)
    await page.goto(appURL(edit(id)))
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Validate draft preview' })).toHaveCount(0)
  }
})

test('masks excluded and missing records while identifying a resolved incomplete Draft', async ({ page }) => {
  for (const id of ['ASG-M02-DEMO/crossed', 'ASG-M02-DEMO/outside', 'missing']) {
    await page.goto(appURL(edit(id)))
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Validate draft preview' })).toHaveCount(0)
  }
  const incompleteId = 'DEMO-FIELDWORK:RIDGE-DRAFT'
  await page.goto(appURL(details(incompleteId)))
  await expect(page.getByRole('heading', { name: /Inspect ridge drains/ })).toBeVisible()
  await expect(page.getByText(/Draft edit preview unavailable: required recorded draft details/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Preview draft edits' })).toHaveCount(0)
  await page.goto(appURL(edit(incompleteId)))
  await expect(page.getByText('Draft data incomplete')).toBeVisible()
})

test('keeps create, edit and opaque Details paths distinct and masks an ambiguous Draft', async ({ page }) => {
  await page.route('**/src/features/review/assignment/testing/assignmentReadFixture.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + `
      const a06Source = assignmentReadFixture.assignments.find(({ id }) => id === detailFixtureIds.inspectionDraft);
      assignmentReadFixture.assignments.push(
        { ...a06Source, id: 'new', title: 'Literal new Draft' },
        { ...a06Source, id: 'draft/new', title: 'Encoded slash Draft' },
        { ...a06Source, id: 'ambiguous' },
        { ...a06Source, id: 'ambiguous' },
      );
    ` })
  })
  await page.goto(appURL(`${draft}/new`))
  await expect(page.getByRole('heading', { name: 'Assignment Draft Preview' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('')
  for (const [id, title] of [['new', 'Literal new Draft'], ['draft/new', 'Encoded slash Draft']]) {
    await page.goto(appURL(details(id)))
    await expect(page.getByRole('heading', { name: `${id} · ${title}` })).toBeVisible()
    await page.getByRole('link', { name: 'Preview draft edits' }).press('Enter')
    await expect(page).toHaveURL(appURL(edit(id)))
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(title)
    await page.getByRole('link', { name: 'Back to Assignment Details' }).press('Enter')
    await expect(page).toHaveURL(appURL(details(id)))
  }
  for (const path of [edit('ambiguous'), `${draft}/%6Eew/edit`]) {
    await page.goto(appURL(path))
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveCount(0)
  }
  await page.evaluate((path) => {
    window.history.pushState(window.history.state, '', path)
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  }, `${draft}/%ZZ/edit`)
  await expect(page).toHaveURL(appURL(`${draft}/%ZZ/edit`))
  await expect(page.getByText('Assignment unavailable')).toBeVisible()
})

for (const width of [320, 1280]) {
  test('FM-B03 explains incomplete recorded Draft at ' + width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(appURL(details('DEMO-FIELDWORK:RIDGE-DRAFT')))
    await expect(page.getByRole('heading', { name: /Inspect ridge drains/ })).toBeVisible()
    await expect(page.getByText(/Draft edit preview unavailable: required recorded draft details/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Preview draft edits' })).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath('incomplete-draft.png'), fullPage: true })
  })
}
