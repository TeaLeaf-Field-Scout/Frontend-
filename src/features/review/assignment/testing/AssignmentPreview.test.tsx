import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AssignmentDetailsPreview, AssignmentListPreview } from '../dev/AssignmentPreviewPages'
import { assignmentFilterSearch, assignmentHistoryOrigin, assignmentReturnLink, readAssignmentFilters, showsAssignmentHistory } from '../dev/assignmentPreviewContext'
import { assignmentDetailPath, assignmentHistoryPath, assignmentListPath, readAssignmentRouteIdentity } from '../dev/assignmentPreviewPaths'
import { assignmentReadFixture as fixture, detailFixtureIds as ids } from './assignmentReadFixture'

describe('Assignment preview route identity', () => {
  it.each([
    ['ASG-M02-DEMO/drainage:ridge', 'ASG-M02-DEMO%2Fdrainage%3Aridge'],
    ['A + #?% café', 'A%20%2B%20%23%3F%25%20caf%C3%A9'],
  ])('round-trips %s as one segment', (id, encoded) => {
    const path = `${assignmentListPath}/${encoded}`
    expect(assignmentDetailPath(id)).toBe(path)
    expect(readAssignmentRouteIdentity(path)).toBe(id)
  })

  it.each(['', ' padded ', '.', '..', 'a\\b', 'literal%2Fslash', 'x\u0000y', 'x\ud800'])(
    'withholds an unsafe or non-round-tripping ID %j', (id) => expect(assignmentDetailPath(id)).toBeUndefined(),
  )

  it.each(['a/b', 'a%2fb', '%E0%A4%A', '%ZZ', '%252F', '%2E%2E', 'abc/'])(
    'rejects malformed or noncanonical path spelling %s',
    (part) => expect(readAssignmentRouteIdentity(`${assignmentListPath}/${part}`)).toBeUndefined(),
  )
})

describe('Assignment preview navigation', () => {
  it('uses whitelisted filter parameters and only trusted return destinations', () => {
    const query = '?status=submitted&q=clear+ridge&type=task&division=ridge&worker=ash'
    expect(assignmentFilterSearch(readAssignmentFilters(query))).toBe(query)
    expect(assignmentReturnLink(`${query}&from=https%3A%2F%2Fexample.test`).to).toBe(assignmentListPath + query)
    expect(assignmentReturnLink('?status=draft&status=completed&type=bogus&from=history&from=history').to).toBe(assignmentListPath)
    expect(assignmentReturnLink(assignmentHistoryOrigin).to).toBe(assignmentHistoryPath)
    expect(showsAssignmentHistory('?section=assignments')).toBe(true)
    expect(showsAssignmentHistory('?section=assignments&section=observations')).toBe(false)
  })

  it('links unique scoped rows while rendering ambiguous and unsafe IDs as text', () => {
    const task = fixture.assignments[0]
    const modified = { ...fixture, assignments: [...fixture.assignments, task, { ...task, id: 'unsafe%2Falias' }] }
    render(<MemoryRouter initialEntries={[assignmentListPath]}><AssignmentListPreview fixture={modified} /></MemoryRouter>)
    const table = within(screen.getByRole('table', { name: 'Fieldwork assignments' }))
    expect(table.getByRole('link', { name: 'ASG-0010' })).toHaveAttribute('href', assignmentDetailPath(ids.sibling))
    expect(table.getAllByText('ASG-0009')).toHaveLength(2)
    expect(table.getByText('unsafe%2Falias')).toBeVisible()
    for (const id of ['ASG-0009', 'unsafe%2Falias', ids.crossed, ids.outside]) {
      expect(table.queryByRole('link', { name: id })).not.toBeInTheDocument()
    }
    expect(table.queryByText(ids.crossed)).not.toBeInTheDocument()
    expect(table.queryByText(ids.outside)).not.toBeInTheDocument()
  })

  it.each([ids.task, ids.crossed, ids.outside, 'missing-record'])('masks unavailable Details for %s', (id) => {
    const modified = { ...fixture, assignments: [...fixture.assignments, fixture.assignments[0]] }
    render(<MemoryRouter initialEntries={[assignmentDetailPath(id)!]}><AssignmentDetailsPreview fixture={modified} /></MemoryRouter>)
    expect(screen.getByText('Assignment unavailable')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Fieldwork Assignments' })).toHaveAttribute('href', assignmentListPath)
    expect(screen.queryByText(id)).not.toBeInTheDocument()
  })
})
