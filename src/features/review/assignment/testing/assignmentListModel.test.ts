import { describe, expect, it } from 'vitest'
import { formatAssignmentDueDate, scopedAssignmentList } from '../presentation/assignmentListModel'
import { assignmentListFixture } from './assignmentListFixture'

describe('Assignment List fixture projection', () => {
  it('includes only exact scope pairs and records eligible for the list, using recorded archive markers', () => {
    const { estates, divisions, assignments } = scopedAssignmentList(assignmentListFixture)

    expect(estates).toEqual(['Demo North Estate (demo-north)', 'Demo South Estate (demo-south)'])
    expect(divisions.map(({ estateId, divisionId, restricted }) => ({ estateId, divisionId, restricted }))).toEqual([
      { estateId: 'demo-north', divisionId: 'ridge', restricted: false },
      { estateId: 'demo-south', divisionId: 'valley', restricted: true },
    ])
    expect(assignments).toHaveLength(7)
    expect(assignments.map(({ id }) => id)).not.toContain('DEMO-FIELDWORK:CROSSED')
    expect(assignments.map(({ id }) => id)).not.toContain('DEMO-FIELDWORK:EXCLUDED')
    expect(assignments.map(({ id }) => id)).not.toContain('DEMO-FIELDWORK:ARCHIVED')
  })

  it('uses scoped IDs when optional location metadata is missing or blank', () => {
    const result = scopedAssignmentList({
      ...assignmentListFixture,
      estates: [{ id: 'demo-north', name: ' ' }],
      divisions: [{ estateId: 'demo-north', divisionId: 'ridge', name: ' ', operationalStatus: 'unknown' }],
    })
    expect(result.estates).toEqual(['demo-north', 'demo-south'])
    expect(result.divisions.map(({ label, restricted }) => ({ label, restricted }))).toEqual([
      { label: 'ridge', restricted: false },
      { label: 'valley', restricted: false },
    ])
  })
})

describe('Assignment due dates', () => {
  it.each([
    ['2026-10-04', '4 Oct 2026'],
    ['2026-10-03T20:00:00Z', '4 Oct 2026'],
    ['2024-02-29', '29 Feb 2024'],
    ['2026-02-30', '—'],
    ['2026-02-30T18:00:00Z', '—'],
    ['2026-10-03T27:00:00Z', '—'],
    ['broken date', '—'],
    ['', '—'],
    [null, '—'],
    [undefined, '—'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatAssignmentDueDate(value)).toBe(expected)
  })
})
