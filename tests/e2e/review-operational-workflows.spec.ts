import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const reviewBase = '/dev/reviews'
const screenshotDir = process.env.REVIEW_SCREENSHOT_DIR

async function saveScreenshot(page: Page, filename: string) {
  if (!screenshotDir) return
  await page.screenshot({ path: join(screenshotDir, filename), fullPage: true })
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

test('completes Division Operational Quarantine, Quarantine Assignment creation across views, and Division Release', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(appURL(`${reviewBase}/division-quarantine`))

  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Division Operational Quarantine', exact: true })).toBeVisible()
  await main.getByRole('link', { name: 'Quarantine a Division' }).click()

  await expect(page).toHaveURL(appURL(`${reviewBase}/division-quarantine/new`))
  await expect(main.getByRole('heading', { name: 'Quarantine a Division' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // Validation when confirming without division/observation.
  await main.getByRole('button', { name: 'Confirm Quarantine' }).click()
  await expect(main.getByRole('alert').filter({ hasText: 'Select a division' })).toBeVisible()

  // Select West Terrace (DIV-006) and diagnosed OBS-006.
  await main.getByLabel(/Division/).selectOption('DIV-006')
  await main.getByLabel(/Linked observation/).selectOption('OBS-006')
  await expect(main.getByText('Grey blight (DIS-002)').first()).toBeVisible()
  await main.getByRole('button', { name: 'Confirm Quarantine' }).click()

  // Active Quarantine Details DQ-001.
  await expect(page).toHaveURL(appURL(`${reviewBase}/division-quarantine/DQ-001`))
  await expect(main.getByRole('heading', { name: 'Division Quarantine DQ-001' })).toBeVisible()
  await expect(main.getByText(/West Terrace \(DIV-006\) · Restricted Operations/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await saveScreenshot(page, 'quarantine-division-active.png')

  // Overview reflects Restricted Operations and active DQ-001.
  await main.getByRole('link', { name: 'Back to Division Operational Quarantine' }).click()
  const statusTable = main.getByRole('table', { name: 'Division operational status' })
  await expect(statusTable.getByRole('row', { name: /West Terrace \(DIV-006\)/ })).toContainText('Restricted Operations')
  const recordsTable = main.getByRole('table', { name: 'Recorded division quarantines' })
  await expect(recordsTable.getByRole('link', { name: 'DQ-001' })).toBeVisible()

  // Duplicate quarantine prevention when reopening the form for DIV-006.
  await main.getByRole('link', { name: 'Quarantine a Division' }).click()
  await expect(main.getByRole('heading', { name: 'Quarantine a Division' })).toBeVisible()
  await main.getByRole('combobox', { name: /^Division/ }).selectOption('DIV-006')
  await expect(main.getByText(/West Terrace \(DIV-006\) is already under Restricted Operations/)).toBeVisible()
  await expect(main.getByRole('button', { name: 'Confirm Quarantine' })).toBeDisabled()
  await main.getByRole('link', { name: 'DQ-001' }).click()

  // Create Quarantine Assignment under DQ-001.
  await main.getByRole('link', { name: 'Create Quarantine Assignment' }).click()
  await expect(page).toHaveURL(appURL(`${reviewBase}/division-quarantine/DQ-001/assignments/new`))
  await expect(main.getByRole('heading', { name: 'Create Quarantine Assignment' })).toBeVisible()
  // Busy worker USR-010 is disabled, available worker USR-016 is preselected.
  await expect(main.getByRole('checkbox', { name: /Ravindu Kumara · USR-010/ })).toBeDisabled()
  await expect(main.getByRole('checkbox', { name: /Tharindu Jayasuriya · USR-016/ })).toBeChecked()

  // Validation before required fields & authorisation are provided.
  await main.getByRole('button', { name: 'Review & assign' }).click()
  await expect(main.getByText('Enter the inspection focus')).toBeVisible()
  await expect(main.getByText('Enter the monitoring window')).toBeVisible()
  await expect(main.getByText('Authorise this Quarantine Assignment to assign it')).toBeVisible()

  await main.getByLabel(/Inspection focus/).fill('West Terrace perimeter & shaded shoots')
  await main.getByLabel(/Monitoring window/).fill('14 days')
  await main.getByRole('checkbox', { name: /I authorise this Quarantine Assignment/ }).check()
  await expectNoHorizontalOverflow(page)
  await saveScreenshot(page, 'quarantine-assignment-form.png')
  await main.getByRole('button', { name: 'Review & assign' }).click()

  const reviewDialog = page.getByRole('dialog', { name: 'Review assignment' })
  await expect(reviewDialog).toBeVisible()
  await reviewDialog.getByRole('button', { name: 'Confirm and assign' }).click()

  // Quarantine Details lists ASG-Q001 (display ID ASG-0101).
  await expect(page).toHaveURL(appURL(`${reviewBase}/division-quarantine/DQ-001`))
  const qaTable = main.getByRole('table', { name: 'Quarantine assignments' })
  await expect(qaTable.getByRole('link', { name: 'ASG-0101' })).toBeVisible()
  await saveScreenshot(page, 'quarantine-assignment-created.png')

  // ASG-Q001 (ASG-0101) is also visible in Fieldwork Assignments details and list, with Edit Assignment and Remove Assignment before work starts.
  await qaTable.getByRole('link', { name: 'ASG-0101' }).click()
  await expect(page).toHaveURL(appURL(`${reviewBase}/assignments/ASG-Q001`))
  await expect(main.getByRole('heading', { name: /ASG-0101 · Quarantine inspection/ })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Edit Assignment' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Remove Assignment' })).toBeVisible()
  await saveScreenshot(page, 'eligible-assignment-details-actions.png')

  // Edit Quarantine Assignment ASG-Q001 (ASG-0101) before work starts.
  await main.getByRole('link', { name: 'Edit Assignment' }).click()
  await expect(main.getByRole('heading', { name: 'Edit Assignment' })).toBeVisible()
  await main.getByLabel(/Quarantine assignment title/).fill('Quarantine inspection · DQ-001 · West Terrace (revised perimeter)')
  await saveScreenshot(page, 'assignment-editing-form.png')
  await main.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(appURL(`${reviewBase}/assignments/ASG-Q001`))
  await expect(main.getByRole('heading', { name: /ASG-0101 · Quarantine inspection · DQ-001 · West Terrace \(revised perimeter\)/ })).toBeVisible()

  // Open Remove Assignment confirmation modal, verify cancel then confirm removal.
  await main.getByRole('button', { name: 'Remove Assignment' }).click()
  const removeModal = page.getByRole('dialog', { name: 'Remove assignment ASG-Q001?' })
  await expect(removeModal).toBeVisible()
  await saveScreenshot(page, 'assignment-removal-confirmation.png')
  await removeModal.getByRole('button', { name: 'Keep assignment' }).click()
  await expect(removeModal).toHaveCount(0)

  await main.getByRole('link', { name: 'Back to Fieldwork Assignments' }).click()
  await expect(main.getByRole('table', { name: 'Fieldwork assignments' }).getByRole('link', { name: 'ASG-0101' })).toBeVisible()
  await saveScreenshot(page, 'fieldwork-assignments-three-columns.png')

  // Open In-progress assignment to verify restricted actions (no Edit or Remove).
  await main.getByRole('table', { name: 'Fieldwork assignments' }).getByRole('link', { name: 'ASG-0011' }).click()
  await expect(main.getByRole('heading', { name: /ASG-0011 · Inspect valley leaves/ })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Edit Assignment' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Remove Assignment' })).toHaveCount(0)
  await saveScreenshot(page, 'in-progress-assignment-restricted-actions.png')
  await main.getByRole('link', { name: 'Back to Fieldwork Assignments' }).click()

  // Return to ASG-Q001 (ASG-0101) -> confirm removal -> removed from active Fieldwork Assignments list and active Quarantine assignments table.
  await main.getByRole('table', { name: 'Fieldwork assignments' }).getByRole('link', { name: 'ASG-0101' }).click()
  await main.getByRole('button', { name: 'Remove Assignment' }).click()
  const confirmRemoveModal = page.getByRole('dialog', { name: 'Remove assignment ASG-Q001?' })
  await confirmRemoveModal.getByLabel(/Cancellation reason/).fill('Superseded by updated containment sweep')
  await confirmRemoveModal.getByRole('button', { name: 'Confirm removal' }).click()

  await expect(page).toHaveURL(appURL(`${reviewBase}/assignments`))
  await expect(main.getByRole('table', { name: 'Fieldwork assignments' }).getByText('ASG-0101')).toHaveCount(0)

  // Navigate back to DQ-001 and release the division.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Quarantine' }).click()
  await main.getByRole('table', { name: 'Recorded division quarantines' }).getByRole('link', { name: 'DQ-001' }).click()
  await expect(main.getByRole('table', { name: 'Quarantine assignments' }).getByText('ASG-0101')).toHaveCount(0)
  await main.getByRole('button', { name: 'Release Division' }).click()

  const releaseDialog = page.getByRole('dialog', { name: 'Release this division?' })
  await releaseDialog.getByRole('button', { name: 'Confirm Release' }).click()
  await expect(releaseDialog.getByText('Enter the reason for release')).toBeVisible()
  await releaseDialog.getByLabel(/Reason for Release/).fill('14-day containment inspection clear')
  await releaseDialog.getByRole('button', { name: 'Confirm Release' }).click()

  await expect(main.getByText(/This quarantine was released/)).toBeVisible()
  await expect(main.getByRole('button', { name: 'Release Division' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Create Quarantine Assignment' })).toHaveCount(0)
})

test('completes Claim, Verify, Flag, Refer to Expert, Request Correction/Resubmission, and End Process workflows with responsive layout', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const main = page.getByRole('main')

  // 1. Submitted OBS-022 -> Claim -> Verify -> End Process -> Archived in Decision History.
  await page.goto(appURL(`${reviewBase}/observations/OBS-022`))
  await expect(main.getByRole('button', { name: 'End Process' })).toHaveCount(0)
  await main.getByRole('button', { name: 'Claim for Review' }).click()
  await page.getByRole('dialog', { name: 'Claim this observation for review?' }).getByRole('button', { name: 'Confirm Claim' }).click()

  await expect(main.getByRole('link', { name: 'Verify Observation' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'End Process' })).toHaveCount(0)
  await main.getByRole('link', { name: 'Verify Observation' }).click()
  await main.getByLabel('Verification note (optional)').fill('Verified clear blister blight evidence')
  await main.getByRole('button', { name: 'Confirm verification' }).click()

  await expect(main.getByRole('button', { name: 'End Process' })).toBeVisible()
  await saveScreenshot(page, 'observation-review-actions-end-process.png')
  await main.getByRole('button', { name: 'End Process' }).click()
  const endVerifyDialog = page.getByRole('dialog', { name: 'End the process for this observation?' })
  await endVerifyDialog.getByLabel(/Completion reason/).fill('Verified observation complete')
  await endVerifyDialog.getByRole('button', { name: 'Confirm End Process' }).click()
  await expect(main.getByText('Archived observation')).toBeVisible()
  await expect(main.getByText(/This observation is archived in Observation History and is strictly read-only\./)).toBeVisible()
  await expect(main.getByRole('button', { name: 'End Process' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Refer to Expert' })).toHaveCount(0)
  await expect(main.getByRole('table', { name: 'Submitted revisions' })).toBeVisible()
  await saveScreenshot(page, 'archived-observation-details-readonly.png')

  // Direct decision route against archived observation is blocked (preserving in-memory SPA state).
  await page.evaluate((targetPath) => {
    window.history.pushState({}, '', targetPath)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, `${reviewBase}/observations/OBS-022/refer`)
  await expect(main.getByText('No decision can be recorded')).toBeVisible()
  await expect(main.getByRole('button', { name: 'Send referral' })).toHaveCount(0)
  await saveScreenshot(page, 'archived-observation-blocked-decision-route.png')
  await main.getByRole('link', { name: 'Back to review' }).first().click()
  await expect(main.getByRole('heading', { name: 'Observation Review · OBS-022' })).toBeVisible()

  // 2. Navigate via Queue in the same SPA session: Submitted OBS-031 -> Claim -> Flag -> Request Correction -> Simulate Resubmission.
  await main.getByRole('link', { name: 'Back to Queue' }).click()
  await expect(main.getByRole('link', { name: '1 in Observation History' })).toBeVisible()
  await main.getByRole('link', { name: 'OBS-031', exact: true }).click()
  await main.getByRole('button', { name: 'Claim for Review' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm Claim' }).click()
  await main.getByRole('link', { name: 'Flag Observation' }).click()

  // Failed validation does not record decision or expose End Process; multiple flag reasons map to concern categories and Other requires explanation.
  const reasonSelect = main.getByLabel(/^Reason/)
  const categorySelect = main.getByLabel(/^Concern category/)
  await expect(reasonSelect.getByRole('option')).toHaveText([
    'Image quality issue',
    'Insufficient evidence',
    'Incorrect disease identification',
    'Incorrect severity assessment',
    'Incorrect location information',
    'Inconsistent observation details',
    'Suspected duplicate observation',
    'Other',
  ])
  await saveScreenshot(page, 'flag-observation-reasons.png')
  await reasonSelect.selectOption('Other')
  await expect(categorySelect).toHaveValue('Other')
  await main.getByRole('button', { name: 'Flag observation' }).click()
  await expect(main.getByText('Enter an explanation when selecting Other')).toBeVisible()
  await reasonSelect.selectOption('Incorrect disease identification')
  await expect(categorySelect).toHaveValue('Diagnosis')
  await main.getByLabel(/Explanation/).fill('Out-of-focus leaf surface and symptom pattern mismatch requires follow-up')
  await main.getByRole('button', { name: 'Flag observation' }).click()

  // End Process is available after Flag.
  await expect(main.getByRole('button', { name: 'End Process' })).toBeVisible()
  await main.getByRole('link', { name: 'Request Correction' }).click()
  await main.getByRole('checkbox', { name: 'Retake a clearer image' }).check()
  await main.getByLabel(/Message to field worker/).fill('Please retake a sharper close-up of the affected leaf.')
  await main.getByRole('button', { name: 'Send correction request' }).click()

  await expect(page).toHaveURL(appURL(`${reviewBase}/corrections/COR-031`))
  await main.getByRole('button', { name: 'Simulate: Field Worker resubmits correction' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Resubmit version 2' }).click()
  await expect(main.getByText('OBSR-031-2').first()).toBeVisible()

  // 3. Flagged completion path: In-review OBS-033 -> Flag Observation -> End Process -> Archived.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Observation Review' }).click()
  await main.getByRole('link', { name: 'OBS-033', exact: true }).click()
  await main.getByRole('link', { name: 'Flag Observation' }).click()
  await main.getByLabel(/Explanation/).fill('Confirmed leaf damage incompatible with healthy canopy; flagging and closing review')
  await main.getByRole('button', { name: 'Flag observation' }).click()
  await expect(main.getByRole('button', { name: 'End Process' })).toBeVisible()
  await main.getByRole('button', { name: 'End Process' }).click()
  const endFlagDialog = page.getByRole('dialog', { name: 'End the process for this observation?' })
  await endFlagDialog.getByLabel(/Completion reason/).fill('Flagged review completed and archived')
  await endFlagDialog.getByRole('button', { name: 'Confirm End Process' }).click()
  await expect(main.getByText('Archived observation')).toBeVisible()
  await expect(main.getByText(/This observation is archived in Observation History and is strictly read-only\./)).toBeVisible()
  await expect(main.getByRole('button', { name: 'End Process' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Refer to Expert' })).toHaveCount(0)
  await expect(main.getByRole('table', { name: 'Submitted revisions' })).toBeVisible()
  await saveScreenshot(page, 'archived-observation-details-readonly.png')

  // Direct decision route against archived observation is blocked (preserving in-memory SPA state).
  await page.evaluate((targetPath) => {
    window.history.pushState({}, '', targetPath)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, `${reviewBase}/observations/OBS-022/refer`)
  await expect(main.getByText('No decision can be recorded')).toBeVisible()
  await expect(main.getByRole('button', { name: 'Send referral' })).toHaveCount(0)
  await saveScreenshot(page, 'archived-observation-blocked-decision-route.png')
  await main.getByRole('link', { name: 'Back to review' }).first().click()
  await expect(main.getByRole('heading', { name: 'Observation Review · OBS-022' })).toBeVisible()

  // 4. Navigate via sidebar at 390px mobile viewport: Verified OBS-015 -> Refer to Expert -> End Process.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: 'Observation Review' }).click()
  await main.getByRole('tab', { name: /^Verified/ }).click()
  await main.getByRole('link', { name: 'OBS-015', exact: true }).click()
  await expectNoHorizontalOverflow(page)
  await main.getByRole('link', { name: 'Refer to Expert' }).click()
  await expectNoHorizontalOverflow(page)
  await main.getByLabel(/Referral note/).fill('Expert confirmation requested for West Terrace Grey blight')
  await main.getByRole('button', { name: 'Send referral' }).click()

  await expect(page).toHaveURL(appURL(`${reviewBase}/referrals?sent=REF-015`))
  await expect(main.getByRole('heading', { name: 'REF-015 progress' })).toBeVisible()
  await main.getByRole('link', { name: 'OBS-015' }).click()

  await expect(main.getByRole('button', { name: 'End Process' })).toBeVisible()
  await main.getByRole('button', { name: 'End Process' }).click()
  const endReferDialog = page.getByRole('dialog', { name: 'End the process for this observation?' })
  await endReferDialog.getByLabel(/Completion reason/).fill('Expert referral submitted and review handoff finalised')
  await endReferDialog.getByRole('button', { name: 'Confirm End Process' }).click()
  await expect(main.getByText('Archived observation')).toBeVisible()

  // Navigate via sidebar to Decision History: shows exactly two primary tables (Observation history and Assignment history).
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decision History' }).click()
  await expect(main.getByRole('table')).toHaveCount(2)
  await expect(main.getByRole('table', { name: 'Archived observations' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: /View Assignment History/i })).toHaveCount(0)
  const obsHistoryTable = main.getByRole('table', { name: 'Observation history' })
  await expect(obsHistoryTable.getByRole('link', { name: 'OBS-022' })).toHaveCount(2)
  await expect(obsHistoryTable.getByRole('link', { name: 'OBS-033' })).toHaveCount(2)
  await expect(obsHistoryTable.getByRole('link', { name: 'OBS-015' })).toHaveCount(3)
  await expect(obsHistoryTable.getByRole('link', { name: 'OBS-031' })).toHaveCount(2)
  const asgHistoryTable = main.getByRole('table', { name: 'Assignment history' })
  await expect(asgHistoryTable).toBeVisible()
  await saveScreenshot(page, 'decision-history-two-tables.png')
})
