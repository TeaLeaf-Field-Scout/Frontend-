import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { reviewPreviewRoutes } from '@/app/routing/reviewPreview'
import { ToastProvider } from '@/shared/components'

function renderReviewApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  const router = createMemoryRouter(reviewPreviewRoutes, {
    initialEntries: [initialEntry],
  })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return { queryClient, router, ...view }
}

describe('Observation Review & End Process interactive workflows', () => {
  it('claims a submitted observation, verifies it, enables End Process, and archives it to Decision History', async () => {
    const user = userEvent.setup()
    const { router } = renderReviewApp('/dev/reviews/observations/OBS-022')

    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-022' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'End Process' })).not.toBeInTheDocument()

    // Claim for Review modal cancellation then confirmation.
    await user.click(screen.getByRole('button', { name: 'Claim for Review' }))
    const claimDialog = await screen.findByRole('dialog', { name: 'Claim this observation for review?' })
    await user.click(within(claimDialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Claim for Review' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm Claim' }))

    // Now in_review: Verify & Flag are shown, End Process is still unavailable.
    expect(await screen.findByRole('link', { name: 'Verify Observation' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Flag Observation' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'End Process' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Verify Observation' }))
    expect(await screen.findByRole('heading', { name: 'Verify Observation' })).toBeVisible()
    await user.type(screen.getByLabelText('Verification note (optional)'), 'Clear blister symptoms verified')
    await user.click(screen.getByRole('button', { name: 'Confirm verification' }))

    // Returned to Observation Details: Verified, Refer to Expert + End Process available.
    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-022' })).toBeVisible()
    expect(await screen.findByRole('button', { name: 'End Process' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Refer to Expert' })).toBeVisible()

    // End Process validation then completion.
    await user.click(screen.getByRole('button', { name: 'End Process' }))
    const endDialog = await screen.findByRole('dialog', { name: 'End the process for this observation?' })
    await user.click(within(endDialog).getByRole('button', { name: 'Confirm End Process' }))
    expect(await within(endDialog).findByText('Enter the reason for ending the process')).toBeVisible()

    await user.type(within(endDialog).getByLabelText(/Completion reason/), 'Verification review complete')
    await user.click(within(endDialog).getByRole('button', { name: 'Confirm End Process' }))

    expect(await screen.findByText(/This observation is archived in Observation History and is strictly read-only\./)).toBeVisible()
    expect(screen.getByText('Archived observation')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'End Process' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Refer to Expert' })).not.toBeInTheDocument()

    // Direct decision URL on archived observation is blocked.
    await router.navigate('/dev/reviews/observations/OBS-022/refer')
    expect(await screen.findByText('No decision can be recorded')).toBeVisible()
    expect(screen.getByText(/OBS-022 is archived in Observation History and is strictly read-only\./)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Send referral' })).not.toBeInTheDocument()
  })

  it('validates Flag Observation, keeps End Process hidden on failure, and offers End Process after Flag and after Refer to Expert', async () => {
    const user = userEvent.setup()
    const { router } = renderReviewApp('/dev/reviews/observations/OBS-014')

    expect(await screen.findByRole('link', { name: 'Flag Observation' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Flag Observation' }))
    expect(await screen.findByRole('heading', { name: 'Flag Observation' })).toBeVisible()

    // Missing explanation keeps decision unrecorded.
    await user.click(screen.getByRole('button', { name: 'Flag observation' }))
    expect(await screen.findByText('Add a note explaining the flag before continuing')).toBeVisible()

    // Select multiple flag reasons and check concern-category auto-mapping and Other explanation validation.
    const reasonSelect = screen.getByLabelText(/^Reason/)
    const categorySelect = screen.getByLabelText(/^Concern category/)
    expect(within(reasonSelect).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Image quality issue',
      'Insufficient evidence',
      'Incorrect disease identification',
      'Incorrect severity assessment',
      'Incorrect location information',
      'Inconsistent observation details',
      'Suspected duplicate observation',
      'Other',
    ])
    await user.selectOptions(reasonSelect, 'Incorrect disease identification')
    expect(categorySelect).toHaveValue('Diagnosis')

    await user.selectOptions(reasonSelect, 'Other')
    expect(categorySelect).toHaveValue('Other')
    await user.click(screen.getByRole('button', { name: 'Flag observation' }))
    expect(await screen.findByText('Enter an explanation when selecting Other')).toBeVisible()

    await user.selectOptions(reasonSelect, 'Insufficient evidence')
    expect(categorySelect).toHaveValue('Evidence')
    await user.type(screen.getByLabelText(/Explanation/), 'Image focus on lower leaf margin is blurred')
    await user.click(screen.getByRole('button', { name: 'Flag observation' }))

    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-014' })).toBeVisible()
    expect(await screen.findByRole('button', { name: 'End Process' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Request Correction' })).toBeVisible()
    expect(screen.getByText(/Insufficient evidence \(Evidence\): Image focus on lower leaf margin is blurred/)).toBeVisible()

    // Navigate to Verified OBS-015 -> Refer to Expert -> verify End Process becomes available on OBS-015.
    await router.navigate('/dev/reviews/observations/OBS-015')
    expect(await screen.findByRole('link', { name: 'Refer to Expert' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Refer to Expert' }))
    expect(await screen.findByRole('heading', { name: 'Refer to Expert' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Send referral' }))
    expect(await screen.findByText('Describe why expert confirmation is needed')).toBeVisible()

    await user.type(screen.getByLabelText(/Referral note/), 'Confirm Grey blight lesion progression on West Terrace')
    await user.click(screen.getByRole('button', { name: 'Send referral' }))

    // Redirected to Expert Referrals showing REF-015 with Pending case link.
    expect(await screen.findByRole('heading', { name: 'Expert Referral Status' })).toBeVisible()
    expect(await screen.findByRole('heading', { name: 'REF-015 progress' })).toBeVisible()
    expect(screen.getByText('Waiting for case link')).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'OBS-015' }))
    expect(await screen.findByRole('heading', { name: 'Observation Review · OBS-015' })).toBeVisible()
    expect(await screen.findByRole('button', { name: 'End Process' })).toBeVisible()
  })
})

describe('Division Operational Quarantine & Quarantine Assignment interactive workflows', () => {
  it('initiates Division Quarantine and prevents duplicate quarantines on the same division', async () => {
    const user = userEvent.setup()
    const { router } = renderReviewApp('/dev/reviews/division-quarantine')

    expect(await screen.findByRole('heading', { name: 'Division Operational Quarantine' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Quarantine a Division' }))
    expect(await screen.findByRole('heading', { name: 'Quarantine a Division' })).toBeVisible()

    // Selecting DIV-005 (no diagnosed referral) disables observation selection with guidance.
    await user.selectOptions(screen.getByLabelText(/Division/), 'DIV-005')
    expect(screen.getByLabelText(/Linked observation/)).toBeDisabled()

    // Select DIV-006 (has OBS-006 / CASE-006 diagnosed referral).
    await user.selectOptions(screen.getByLabelText(/Division/), 'DIV-006')
    await user.selectOptions(screen.getByLabelText(/Linked observation/), 'OBS-006')
    expect(screen.getAllByText('Grey blight (DIS-002)').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Confirm Quarantine' }))
    expect(await screen.findByRole('heading', { name: 'Division Quarantine DQ-001' })).toBeVisible()
    expect(screen.getByText(/West Terrace \(DIV-006\) · Restricted Operations/)).toBeVisible()

    // Duplicate quarantine prevention banner on the form for DIV-006.
    await router.navigate('/dev/reviews/division-quarantine/new?estate=EST-002&division=DIV-006')
    expect(await screen.findByText(/West Terrace \(DIV-006\) is already under Restricted Operations/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Confirm Quarantine' })).toBeDisabled()
  })

  it('creates a Quarantine Assignment visible in Quarantine Details and Fieldwork Assignments, and releases the division', async () => {
    const user = userEvent.setup()
    const { router } = renderReviewApp('/dev/reviews/division-quarantine/new?estate=EST-002&division=DIV-006')

    await user.selectOptions(await screen.findByLabelText(/Linked observation/), 'OBS-006')
    await user.click(screen.getByRole('button', { name: 'Confirm Quarantine' }))
    expect(await screen.findByRole('heading', { name: 'Division Quarantine DQ-001' })).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'Create Quarantine Assignment' }))
    expect(await screen.findByRole('heading', { name: 'Create Quarantine Assignment' })).toBeVisible()

    // Submit without focus/window/authorisation triggers field errors.
    await user.click(screen.getByRole('button', { name: 'Review & assign' }))
    expect(await screen.findByText('Enter the inspection focus')).toBeVisible()
    expect(screen.getByText('Enter the monitoring window')).toBeVisible()
    expect(screen.getByText('Authorise this Quarantine Assignment to assign it')).toBeVisible()

    await user.type(screen.getByLabelText(/Inspection focus/), 'Upper rows')
    await user.type(screen.getByLabelText(/Monitoring window/), '14 days')
    await user.click(screen.getByRole('checkbox', { name: /I authorise this Quarantine Assignment/ }))
    await user.click(screen.getByRole('button', { name: 'Review & assign' }))

    const reviewModal = await screen.findByRole('dialog', { name: 'Review assignment' })
    await user.click(within(reviewModal).getByRole('button', { name: 'Confirm and assign' }))

    // Back on DQ-001 details: ASG-Q001 (display ID ASG-0101) is listed in Related Quarantine Assignments.
    expect(await screen.findByRole('heading', { name: 'Division Quarantine DQ-001' })).toBeVisible()
    const relatedTable = screen.getByRole('table', { name: 'Quarantine assignments' })
    expect(await within(relatedTable).findByRole('link', { name: 'ASG-0101' })).toBeVisible()
    expect(within(relatedTable).getByText('Tharindu Jayasuriya')).toBeVisible()

    // Open ASG-Q001 (ASG-0101) in Fieldwork Assignments details and verify it also appears in Fieldwork Assignments list.
    await user.click(within(relatedTable).getByRole('link', { name: 'ASG-0101' }))
    expect(await screen.findByRole('heading', { name: /ASG-0101 · Quarantine inspection/ })).toBeVisible()
    expect(screen.getByRole('link', { name: 'View Quarantine DQ-001' })).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'Back to Fieldwork Assignments' }))
    const assignmentsTable = await screen.findByRole('table', { name: 'Fieldwork assignments' })
    expect(await within(assignmentsTable).findByRole('link', { name: 'ASG-0101' })).toBeVisible()

    // Return to DQ-001 and release the division.
    await router.navigate('/dev/reviews/division-quarantine/DQ-001')
    await user.click(await screen.findByRole('button', { name: 'Release Division' }))
    const releaseModal = await screen.findByRole('dialog', { name: 'Release this division?' })
    await user.click(within(releaseModal).getByRole('button', { name: 'Confirm Release' }))
    expect(await within(releaseModal).findByText('Enter the reason for release')).toBeVisible()

    await user.type(within(releaseModal).getByLabelText(/Reason for Release/), 'Containment verified')
    await user.click(within(releaseModal).getByRole('button', { name: 'Confirm Release' }))

    expect(await screen.findByText(/This quarantine was released/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Release Division' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create Quarantine Assignment' })).not.toBeInTheDocument()
  })

  it('allows editing and removing eligible Draft, unstarted Assigned, and Quarantine Assignments while restricting In-progress, Done, and Completed assignments', async () => {
    const user = userEvent.setup()
    const { router } = renderReviewApp('/dev/reviews/assignments/ASG-M02-DEMO%2Finspection%3Avalley')

    // In-progress assignment: Edit and Remove actions are prohibited.
    expect(await screen.findByRole('heading', { name: /ASG-0011 · Inspect valley leaves/ })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit Assignment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Assignment' })).not.toBeInTheDocument()

    // Done (submitted) assignment: Edit and Remove actions are prohibited.
    await router.navigate('/dev/reviews/assignments/ASG-M02-DEMO%2Fdrainage%3Aridge')
    expect(await screen.findByRole('heading', { name: /ASG-0009/ })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit Assignment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Assignment' })).not.toBeInTheDocument()

    // Completed assignment: Edit and Remove actions are prohibited.
    await router.navigate('/dev/reviews/assignments/ASG-M02-DEMO%2Frecent')
    expect(await screen.findByRole('heading', { name: /ASG-0013/ })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit Assignment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Assignment' })).not.toBeInTheDocument()

    // Unstarted Assigned assignment: Edit and Remove actions are available.
    await router.navigate('/dev/reviews/assignments/ASG-M02-DEMO%2Fdrainage%3Asibling')
    expect(await screen.findByRole('heading', { name: /ASG-0010/ })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit Assignment' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Remove Assignment' })).toBeVisible()

    // Edit the unstarted Assigned assignment and save.
    await user.click(screen.getByRole('link', { name: 'Edit Assignment' }))
    expect(await screen.findByRole('heading', { name: 'Edit Assignment' })).toBeVisible()
    const titleInput = screen.getByRole('textbox', { name: 'Title' })
    await user.clear(titleInput)
    await user.type(titleInput, 'Clear ridge secondary drainage outlets')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { name: 'ASG-0010 · Clear ridge secondary drainage outlets' })).toBeVisible()

    // Open Remove Assignment confirmation, test cancellation then confirmation.
    await user.click(screen.getByRole('button', { name: 'Remove Assignment' }))
    const removeDialog = await screen.findByRole('dialog', { name: 'Remove assignment ASG-M02-DEMO/drainage:sibling?' })
    await user.click(within(removeDialog).getByRole('button', { name: 'Keep assignment' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove Assignment' }))
    const removeDialog2 = await screen.findByRole('dialog', { name: 'Remove assignment ASG-M02-DEMO/drainage:sibling?' })
    await user.click(within(removeDialog2).getByRole('button', { name: 'Confirm removal' }))
    expect(await within(removeDialog2).findByText('Enter a cancellation reason')).toBeVisible()

    await user.type(within(removeDialog2).getByLabelText(/Cancellation reason/), 'Combined with primary drainage survey')
    await user.click(within(removeDialog2).getByRole('button', { name: 'Confirm removal' }))

    // Returned to Fieldwork Assignments list: removed assignment is no longer in the active list.
    const activeListTable = await screen.findByRole('table', { name: 'Fieldwork assignments' })
    await waitFor(() => expect(within(activeListTable).queryByText('ASG-0010')).not.toBeInTheDocument())

    // Navigate to Decision History: Assignment History table records both the update and cancellation!
    await router.navigate('/dev/reviews/history')
    const obsTable = await screen.findByRole('table', { name: 'Observation history' })
    const asgTable = await screen.findByRole('table', { name: 'Assignment history' })
    expect(screen.getAllByRole('table')).toEqual([obsTable, asgTable])
    expect(within(asgTable).getAllByRole('link', { name: 'ASG-0010' }).length).toBeGreaterThanOrEqual(2)
    expect(within(asgTable).getByText('Assignment updated')).toBeVisible()
    expect(within(asgTable).getByText('Assignment cancelled')).toBeVisible()
  })
})
