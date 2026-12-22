import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AssignmentDetails } from '../presentation/AssignmentDetails'
import { AssignmentHistory } from '../presentation/AssignmentHistory'
import { assignmentReadFixture as fixture, detailFixtureIds as ids } from './assignmentReadFixture'

const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling

describe('Assignment Details and Activity', () => {
  it('shows full recorded details, fieldwork requirements and activity in source order', () => {
    render(<AssignmentDetails fixture={fixture} assignmentId={ids.task} />)

    expect(screen.getByRole('heading', { level: 1, name: `${ids.task} · Clear the ridge drainage channels` })).toBeVisible()
    expect(screen.queryByText('Demo data')).not.toBeInTheDocument()
    expect(fact('Assignment ID')).toHaveTextContent(ids.task)
    expect(fact('Type')).toHaveTextContent('Task')
    expect(fact('Estate')).toHaveTextContent('demo-hill · Demo Hill Estate')
    expect(fact('Division')).toHaveTextContent('ridge · Upper Ridge')
    expect(fact('Field worker')).toHaveTextContent('Demo Worker Alder')
    expect(fact('Status')).toHaveTextContent('Done')
    expect(fact('Priority')).toHaveTextContent('High')
    expect(fact('Due date')).toHaveTextContent('17 Dec 2026')
    expect(fact('Instructions')).toHaveTextContent('Clear the drainage channels and record the length cleared.')
    expect(fact('Worker acceptance')).toHaveTextContent('13 Dec 2026 · 09:45')
    expect(fact('Submission')).toHaveTextContent('14 Dec 2026 · 09:00')
    expect(fact('Completion')).toHaveTextContent('Not recorded')
    const stages = screen.getByRole('list', { name: 'Assignment lifecycle' })
    expect(within(stages).getByText('Done')).toHaveAttribute('aria-current', 'step')
    expect(stages.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
    expect(screen.getByText(/Illustrative lifecycle stages/)).toBeVisible()
    expect(fact('Photos')).toHaveTextContent('Required · at least 2')
    expect(fact('Task inputs')).toHaveTextContent('Length cleared (m) · Required')
    expect(fact('Task inputs')).toHaveTextContent('Damage found · Optional')
    expect(fact('Completion notes')).toHaveTextContent('Required')
    expect(within(screen.getByRole('list', { name: 'Recorded assignment activity' })).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Demo worker acknowledged the task.', 'Demo worker submitted the task record.',
    ])
    expect(screen.getByRole('list', { name: 'Related assignments' })).toHaveTextContent(`${ids.sibling} · Demo Worker Ash`)
    expect(screen.queryByText(/demo-worker-alder|Crossed-pair|Out-of-scope/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('renders a summary without using Completed to generate history or timestamps', () => {
    render(<AssignmentDetails fixture={fixture} assignmentId={ids.summary} />)

    expect(screen.getByText('Summary record')).toBeVisible()
    expect(fact('Status')).toHaveTextContent('Completed')
    expect(fact('Field worker')).toHaveTextContent('Not assigned')
    for (const label of ['Completion', 'Worker acceptance', 'Submission', 'Due date', 'Instructions', 'Priority']) {
      expect(fact(label)).toHaveTextContent('Not recorded')
    }
    expect(screen.getByText('Lifecycle progress not recorded.')).toBeVisible()
    expect(screen.getByText('No activity recorded.')).toBeVisible()
    expect(screen.queryByRole('list', { name: 'Recorded assignment activity' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Inspection observation form requirements' })).not.toBeInTheDocument()
  })

  it('shows the recorded Inspection form summary without numeric photo rules or inferred worker acceptance', () => {
    render(<AssignmentDetails fixture={fixture} assignmentId={ids.inspection} />)

    expect(within(screen.getByRole('list', { name: 'Assignment lifecycle' })).getByText('In progress')).toHaveAttribute('aria-current', 'step')
    expect(fact('Worker acceptance')).toHaveTextContent('Not recorded')
    const requirements = screen.getByRole('table', { name: 'Inspection observation form requirements' })
    expect(requirements).toHaveTextContent('Multiple tea leaf photos')
    expect(requirements).not.toHaveTextContent('minimum')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('displays a recorded Task photo minimum without enforcing the legacy entry form limit', () => {
    const task = fixture.assignments.find(({ id }) => id === ids.task)!
    const data = { ...fixture, assignments: [{ ...task, taskRequirements: { photos: { level: 'optional', minimum: 24 } } }] }
    const { rerender } = render(<AssignmentDetails fixture={data} assignmentId={ids.task} />)

    expect(fact('Photos')).toHaveTextContent('Optional · at least 24')
    rerender(<AssignmentDetails fixture={{ ...data, assignments: [{ ...task, taskRequirements: { photos: { level: 'required', minimum: NaN } } }] }}
      assignmentId={ids.task} />)
    expect(fact('Photos')).toHaveTextContent('Required · minimum not recorded')
  })

  it.each([ids.crossed, ids.outside, 'unknown-id', ids.task])('masks unavailable or ambiguous selection %s', (id) => {
    const task = fixture.assignments.find(({ id: recordId }) => recordId === ids.task)!
    render(<AssignmentDetails fixture={{ ...fixture, assignments: [...fixture.assignments, task] }} assignmentId={id} />)
    expect(screen.getByText('Assignment unavailable')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Activity' })).not.toBeInTheDocument()
    expect(screen.queryByText(id)).not.toBeInTheDocument()
  })
})

describe('Assignment History', () => {
  it('renders scoped completed records in order, with explicit missing and invalid times', () => {
    render(<AssignmentHistory fixture={fixture} />)
    const table = screen.getByRole('table', { name: 'Completed assignments' })

    expect(screen.getByRole('heading', { name: 'Assignment History' })).toBeVisible()
    expect(screen.queryByText('Demo data')).not.toBeInTheDocument()
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Assignment ID', 'Division', 'Field worker', 'Completed at',
    ])
    expect(within(table).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
      ids.recent, ids.older, ids.summary, ids.missing,
    ])
    expect(within(table).getByText('15 Dec 2026 · 09:00')).toBeVisible()
    expect(within(table).getAllByText('Not recorded')).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'Completed assignments scroll area' })).toHaveAttribute('tabindex', '0')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the empty state when no completed records are visible in the fixture scope', () => {
    render(<AssignmentHistory fixture={{ ...fixture, scope: [] }} />)

    expect(screen.getByText('No completed assignments')).toBeVisible()
    expect(screen.queryByText(ids.recent)).not.toBeInTheDocument()
  })
})
