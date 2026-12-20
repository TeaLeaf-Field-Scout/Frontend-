import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AssignmentList } from '../presentation/AssignmentList'
import { assignmentListFixture as fixture } from './assignmentListFixture'

const table = () => screen.getByRole('table', { name: 'Fieldwork assignments' })
const fixtureRow = (id: string) => within(table()).getByText(`DEMO-FIELDWORK:${id}`, { exact: true }).closest('tr')!

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  await user.click(screen.getByRole('combobox', { name: new RegExp(`^${label}:`) }))
  await user.click(within(screen.getByRole('listbox', { name: label })).getByRole('option', { name: value }))
}

describe('Assignment List', () => {
  it('renders a labelled synthetic list with the five legacy columns and a keyboard-accessible scroll region', () => {
    render(<AssignmentList fixture={fixture} />)

    expect(screen.getByRole('heading', { name: 'Fieldwork Assignments' })).toBeVisible()
    expect(screen.queryByText('Demo data')).not.toBeInTheDocument()
    expect(screen.getByText('Draft creation and editing use synthetic options. Changes are temporary. No assignments are saved or dispatched.')).toBeVisible()
    expect(screen.getByText('Demo North Estate (demo-north) · Demo South Estate (demo-south) · 7 assignments')).toBeVisible()
    expect(within(table()).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Assignment', 'Division', 'Field worker', 'Due', 'Status',
    ])
    expect(screen.getByRole('region', { name: 'Fieldwork assignments scroll area' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tabpanel', { name: 'All 7' })).toContainElement(table())
  })

  it('displays every recorded status and selects Done for stored submitted records', async () => {
    const user = userEvent.setup()
    render(<AssignmentList fixture={fixture} />)
    const labels = ['Draft', 'Assigned', 'In progress', 'Done', 'Completed', 'Cancelled', 'Reassigned']
    for (const label of labels) {
      expect(screen.getByRole('tab', { name: `${label} 1` })).toBeVisible()
      expect(within(table()).getByRole('cell', { name: label })).toBeVisible()
    }
    expect(within(table()).queryByRole('cell', { name: 'Submitted' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Done 1' }))
    expect(screen.getByRole('tabpanel', { name: 'Done 1' })).toContainElement(fixtureRow('VALLEY-DONE'))
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
  })

  it.each([
    ['  valley-done  ', 'VALLEY-DONE'],
    [' inspect ridge tea LEAVES ', 'RIDGE-IN-PROGRESS'],
  ])('searches Assignment ID and title for %s', async (search, expected) => {
    const user = userEvent.setup()
    render(<AssignmentList fixture={fixture} />)
    await user.type(screen.getByRole('searchbox', { name: 'Search assignments' }), search)

    expect(fixtureRow(expected)).toBeVisible()
    expect(within(fixtureRow(expected)).getByText(fixture.assignments.find(({ id }) => id === `DEMO-FIELDWORK:${expected}`)!.title, { exact: true })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'All 1' })).toBeVisible()
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
  })

  it.each([
    ['Type', 'Inspection', 'All 4', 'RIDGE-DRAFT'],
    ['Type', 'Task', 'All 3', 'RIDGE-ASSIGNED'],
    ['Division', 'valley Lower Valley (demo-south)', 'All 3', 'VALLEY-DONE'],
    ['Field worker', 'Amara Silva', 'All 2', 'RIDGE-ASSIGNED'],
  ])('filters by %s using %s', async (label, selected, count, visibleId) => {
    const user = userEvent.setup()
    render(<AssignmentList fixture={fixture} />)
    await choose(user, label, selected)

    expect(screen.getByRole('tab', { name: count })).toBeVisible()
    expect(fixtureRow(visibleId)).toBeVisible()
  })

  it('combines toolbar and status filters and resets the toolbar while retaining the status tab', async () => {
    const user = userEvent.setup()
    render(<AssignmentList fixture={fixture} />)
    const search = screen.getByRole('searchbox', { name: 'Search assignments' })
    const reset = screen.getByRole('button', { name: 'Reset filters' })
    expect(reset).toBeDisabled()

    await user.type(search, 'drains')
    await choose(user, 'Type', 'Task')
    await choose(user, 'Division', 'valley Lower Valley (demo-south)')
    await choose(user, 'Field worker', 'Amara Silva')
    expect(screen.getByRole('tab', { name: 'All 1' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Done 1' })).toBeVisible()
    await user.click(screen.getByRole('tab', { name: 'Assigned 0' }))
    expect(screen.getByText('No matching assignments')).toBeVisible()

    await user.click(reset)
    expect(search).toHaveValue('')
    for (const label of ['Type', 'Division', 'Field worker']) {
      expect(screen.getByRole('combobox', { name: `${label}: All` })).toBeVisible()
    }
    expect(screen.getByRole('tab', { name: 'Assigned 1' })).toHaveAttribute('aria-selected', 'true')
    expect(fixtureRow('RIDGE-ASSIGNED')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'All 7' })).toBeVisible()
    expect(reset).toBeDisabled()
  })

  it('distinguishes an empty dataset from a search with no matches', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<AssignmentList fixture={{ ...fixture, assignments: [] }} />)

    expect(screen.getByText('No assignments available')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'All 0' })).toBeVisible()
    rerender(<AssignmentList fixture={fixture} />)
    await user.type(screen.getByRole('searchbox', { name: 'Search assignments' }), 'never entered')
    expect(screen.getByText('No matching assignments')).toBeVisible()
    expect(screen.queryByText('No assignments available')).not.toBeInTheDocument()
  })

  it('does not disclose out-of-scope or crossed-pair records through rows, counts, banners or filter options', async () => {
    const user = userEvent.setup()
    render(<AssignmentList fixture={fixture} />)

    expect(screen.getByRole('tab', { name: 'All 7' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Done 1' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Completed 1' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Cancelled 1' })).toBeVisible()
    expect(screen.queryByText(/DEMO-FIELDWORK:(CROSSED|EXCLUDED|ARCHIVED)|Excluded Estate|Excluded Boundary|Crossed Valley/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Division: All' }))
    expect(within(screen.getByRole('listbox', { name: 'Division' })).getAllByRole('option')).toHaveLength(3)
    await user.click(screen.getByRole('combobox', { name: 'Field worker: All' }))
    expect(within(screen.getByRole('listbox', { name: 'Field worker' })).queryByRole('option', { name: /Crossed|Excluded/ })).not.toBeInTheDocument()
  })

  it('displays recorded restrictions, unassigned workers and safe date/name fallbacks', () => {
    render(<AssignmentList fixture={fixture} />)

    expect(screen.getByText('Recorded Restricted Operations')).toBeVisible()
    expect(screen.getByText('valley Lower Valley (demo-south)')).toBeVisible()
    expect(screen.getByText('Enforcement is unavailable in this preview.')).toBeVisible()
    expect(within(fixtureRow('VALLEY-DONE')).getByText('Restricted Operations')).toBeVisible()
    expect(within(fixtureRow('RIDGE-DRAFT')).queryByText('Restricted Operations')).not.toBeInTheDocument()
    expect(within(fixtureRow('RIDGE-DRAFT')).getByText('Not assigned')).toBeVisible()
    expect(within(fixtureRow('VALLEY-CANCELLED')).getByText('demo-unnamed-worker')).toBeVisible()
    expect(within(fixtureRow('RIDGE-DRAFT')).getByText('4 Oct 2026')).toBeVisible()
    expect(within(fixtureRow('VALLEY-DONE')).getByText('4 Oct 2026')).toBeVisible()
    expect(within(fixtureRow('VALLEY-COMPLETED')).getByText('—')).toBeVisible()
    expect(within(fixtureRow('RIDGE-ASSIGNED')).getByText('—')).toBeVisible()
  })

  it('supports keyboard filtering and provides no row navigation or mutation controls', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch')
    try {
      render(<AssignmentList fixture={fixture} />)

      screen.getByRole('combobox', { name: 'Type: All' }).focus()
      await user.keyboard('{Enter}{End}{Enter}')
      expect(screen.getByRole('combobox', { name: 'Type: Task' })).toHaveFocus()
      expect(screen.getByRole('tab', { name: 'All 3' })).toBeVisible()
      expect(fixtureRow('VALLEY-DONE')).not.toHaveAttribute('tabindex')
      await user.click(within(fixtureRow('VALLEY-DONE')).getByText('DEMO-FIELDWORK:VALLEY-DONE'))
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /create|edit|assign|dispatch|cancel|complete|restore/i })).not.toBeInTheDocument()
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      fetch.mockRestore()
    }
  })
})
