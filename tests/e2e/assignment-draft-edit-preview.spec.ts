import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const list = '/dev/reviews/assignments'
const draft = `${list}/draft`
const history = '/dev/reviews/history'
const taskId = 'ASG-A06-DEMO/task:valley'
const inspectionId = 'ASG-A06-DEMO/inspection:ridge'
const assignedId = 'ASG-M02-DEMO/drainage:sibling'
const taskTitle = 'Check the lower valley drains'
const heading = 'Edit Assignment'
const details = (id: string) => `${list}/${encodeURIComponent(id)}`
const edit = (id: string) => `${draft}/${encodeURIComponent(id)}/edit`

for (const width of [320, 1280]) {
  test(`edits a recorded Draft, saves changes, and updates Assignment History at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const filters = '?status=draft&q=lower+valley&type=task'
    await page.goto(appURL(list + filters))
    const search = page.getByRole('searchbox', { name: 'Search assignments' })
    await expect(search).toHaveValue('lower valley')
    await expect(page.getByRole('tab', { name: 'Draft 1' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('link', { name: 'ASG-0018' }).press('Enter')
    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await expect(page.getByRole('button', { name: 'Remove Assignment' })).toBeVisible()
    await page.getByRole('link', { name: 'Edit Assignment' }).press('Enter')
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

    const saveChanges = page.getByRole('button', { name: 'Save changes' })
    await title.fill('')
    await saveChanges.press('Enter')
    await expect(title).toBeFocused()
    await expect(title).toHaveAccessibleDescription('Enter a title.')

    // Test Cancel behavior preserves original values.
    await title.fill('Discard this edit')
    await page.getByRole('link', { name: 'Cancel' }).press('Enter')
    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await expect(page.getByRole('heading', { name: `ASG-0018 · ${taskTitle}` })).toBeVisible()

    // Reopen Edit Assignment and save real changes.
    await page.getByRole('link', { name: 'Edit Assignment' }).press('Enter')
    await title.fill('Check lower valley drains and culverts')
    await estate.selectOption('demo-hill')
    await expect(division).toHaveValue('')
    await expect(worker).toHaveValue('')
    await division.selectOption('ridge')
    await expect(worker.getByRole('option', { name: 'Demo Worker Sedge' })).toHaveCount(0)
    await worker.selectOption('draft-demo-worker-alder')
    await saveChanges.press('Enter')
    expect(dataRequests).toEqual([])

    await expect(page).toHaveURL(appURL(details(taskId) + filters))
    await expect(page.getByRole('heading', { name: 'ASG-0018 · Check lower valley drains and culverts' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Recorded assignment activity' })).toContainText('Assignment details updated by Malini Fernando')
  })
}

test('edits and removes an eligible unstarted Assigned assignment and updates Decision History', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(appURL(details(assignedId)))
  await expect(page.getByRole('heading', { name: 'ASG-0010 · Clear the ridge drainage channels' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit Assignment' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove Assignment' })).toBeVisible()

  await page.getByRole('link', { name: 'Edit Assignment' }).click()
  await expect(page.getByRole('heading', { name: heading })).toBeVisible()
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Clear secondary ridge drainage channels')
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page).toHaveURL(appURL(details(assignedId)))
  await expect(page.getByRole('heading', { name: 'ASG-0010 · Clear secondary ridge drainage channels' })).toBeVisible()

  // Remove Assignment confirmation and removal from active list.
  await page.getByRole('button', { name: 'Remove Assignment' }).click()
  const modal = page.getByRole('dialog', { name: `Remove assignment ${assignedId}?` })
  await expect(modal).toBeVisible()
  await modal.getByRole('button', { name: 'Confirm removal' }).click()
  await expect(modal.getByText('Enter a cancellation reason')).toBeVisible()
  await modal.getByLabel(/Cancellation reason/).fill('Merged into main ridge drainage inspection')
  await modal.getByRole('button', { name: 'Confirm removal' }).click()

  await expect(page).toHaveURL(appURL(list))
  await expect(page.getByRole('table', { name: 'Fieldwork assignments' }).getByText('ASG-0010')).toHaveCount(0)

  // Verify Assignment History records the update and cancellation.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decision History' }).click()
  const asgHistory = page.getByRole('table', { name: 'Assignment history' })
  await expect(asgHistory.getByRole('link', { name: 'ASG-0010' })).toHaveCount(2)
  await expect(asgHistory.getByText('Assignment updated')).toBeVisible()
  await expect(asgHistory.getByText('Assignment cancelled')).toBeVisible()
})

test('opens the recorded Inspection directly and preserves History context', async ({ page }) => {
  await page.goto(appURL(edit(inspectionId) + '?from=history'))
  await expect(page.getByRole('heading', { name: 'Inspection observation guidance' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Inspect upper ridge leaves')
  await expect(page.getByRole('combobox', { name: 'Field worker (optional)' })).toHaveValue('')
  await page.getByRole('link', { name: 'Back to Assignment Details' }).press('Enter')
  await expect(page).toHaveURL(appURL(details(inspectionId) + '?from=history'))
  await page.getByRole('link', { name: 'Back to Decision History' }).press('Enter')
  await expect(page).toHaveURL(appURL(history))
  await expect(page.getByRole('table', { name: 'Assignment history' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Observation history' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Assignment history' }).getByText(inspectionId)).toHaveCount(0)
})

test('withholds edit and remove entries and masks direct edit requests for started, Done, Completed, and Cancelled records', async ({ page }) => {
  const lockedIds = [
    'ASG-M02-DEMO/drainage:ridge',
    'ASG-M02-DEMO/inspection:valley',
    'ASG-M02-DEMO/recent',
    'ASG-M02-DEMO/cancelled',
  ]
  for (const id of lockedIds) {
    await page.goto(appURL(details(id)))
    await expect(page.getByRole('link', { name: 'Edit Assignment' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Remove Assignment' })).toHaveCount(0)
    await page.goto(appURL(edit(id)))
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
  }
})

test('masks excluded and missing records while identifying a resolved incomplete Draft', async ({ page }) => {
  for (const id of ['ASG-M02-DEMO/crossed', 'ASG-M02-DEMO/outside', 'missing']) {
    await page.goto(appURL(edit(id)))
    await expect(page.getByText('Assignment unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
  }
  const incompleteId = 'DEMO-FIELDWORK:RIDGE-DRAFT'
  await page.goto(appURL(details(incompleteId)))
  await expect(page.getByRole('heading', { name: /Inspect ridge drains/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit Assignment' })).toHaveCount(0)
  await page.goto(appURL(edit(incompleteId)))
  await expect(page.getByText('Assignment data incomplete')).toBeVisible()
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
    await page.getByRole('link', { name: 'Edit Assignment' }).press('Enter')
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
