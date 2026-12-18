import { describe, expect, it } from 'vitest'
import { parseAssignmentTimestamp, scopedAssignmentList } from '../presentation/assignmentListModel'
import { assignmentDetails, assignmentHistory } from '../presentation/assignmentReadModel'
import { assignmentReadFixture as fixture, detailFixtureIds as ids } from './assignmentReadFixture'

describe('scoped Assignment details and History', () => {
  it('resolves opaque identifiers exactly and omits crossed and out-of-scope group members', () => {
    const detail = assignmentDetails(fixture, ids.task)
    expect(detail?.record.id).toBe(ids.task)
    expect(detail?.group.map(({ id }) => id)).toEqual([ids.sibling])
    expect(assignmentDetails(fixture, ids.crossed)).toBeNull()
    expect(assignmentDetails(fixture, ids.outside)).toBeNull()
    expect(assignmentDetails(fixture, ids.task.toUpperCase())).toBeNull()
  })

  it('rejects duplicate scoped identities for detail, group and history', () => {
    const duplicate = fixture.assignments.filter(({ id }) => id === ids.sibling || id === ids.recent)
    const ambiguous = { ...fixture, assignments: [...fixture.assignments, ...duplicate] }

    expect(assignmentDetails(ambiguous, ids.sibling)).toBeNull()
    expect(assignmentDetails(ambiguous, ids.task)?.group).toEqual([])
    expect(assignmentHistory(ambiguous).map(({ record }) => record.id)).not.toContain(ids.recent)
  })

  it('does not let an excluded duplicate change the in-scope selection', () => {
    const crossed = fixture.assignments.find(({ id }) => id === ids.crossed)!
    const data = { ...fixture, assignments: [...fixture.assignments, { ...crossed, id: ids.task }] }

    expect(assignmentDetails(data, ids.task)?.record.title).toBe('Clear the ridge drainage channels')
  })

  it('orders History by the instant across offsets, leaving undated completions at the end', () => {
    const data = {
      ...fixture,
      assignments: fixture.assignments.map((row) => {
        if (row.id === ids.recent) return { ...row, completedAt: '2026-12-15T00:00:00-04:00' }
        if (row.id === ids.older) return { ...row, completedAt: '2026-12-15T12:00:00+12:00' }
        return row
      }),
    }

    expect(assignmentHistory(data).map(({ record }) => record.id)).toEqual([ids.recent, ids.older, ids.summary, ids.missing])
  })
})

describe('legacy fixture History and list cutoff', () => {
  it('shows a completion in History immediately while retaining it in the main list', () => {
    const data = { ...fixture, referenceTime: new Date('2026-12-15T03:30:00Z') }

    expect(assignmentHistory(data).map(({ record }) => record.id)).toContain(ids.recent)
    expect(scopedAssignmentList(data).assignments.map(({ id }) => id)).toContain(ids.recent)
  })

  it.each([
    ['2026-12-15T07:59:59.999Z', true],
    ['2026-12-15T08:00:00.000Z', false],
    ['2026-12-15T08:00:00.001Z', false],
  ])('at %s, list visibility is %s and History visibility is unchanged', (time, listed) => {
    const data = { ...fixture, referenceTime: new Date(time) }
    const list = scopedAssignmentList(data).assignments.map(({ id }) => id)

    expect(list.includes(ids.older)).toBe(listed)
    expect(list).toEqual(expect.arrayContaining([ids.cancelled, ids.summary, ids.missing]))
    const history = assignmentHistory(data).map(({ record }) => record.id)
    expect(history).toContain(ids.older)
    expect(history).not.toContain(ids.cancelled)
  })

  it('honours a precomputed marker only when a completion cutoff cannot be calculated', () => {
    const data = {
      ...fixture,
      assignments: fixture.assignments.map((row) => [ids.recent, ids.missing, ids.cancelled].some((id) => id === row.id)
        ? { ...row, archived: true }
        : row),
    }
    const list = scopedAssignmentList(data).assignments.map(({ id }) => id)

    expect(list).toContain(ids.recent)
    expect(list).toContain(ids.cancelled)
    expect(list).not.toContain(ids.missing)
    expect(assignmentHistory(data).map(({ record }) => record.id)).toContain(ids.missing)
  })

  it.each(['2026-12-15', '2026-12-15T09:00:00', '2026-02-30T09:00:00Z', '2026-12-15T25:00:00Z'])(
    'does not manufacture an instant from %s', (input) => expect(parseAssignmentTimestamp(input)).toBeNull(),
  )
})
