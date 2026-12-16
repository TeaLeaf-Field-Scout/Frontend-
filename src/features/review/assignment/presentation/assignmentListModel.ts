import { DISPLAY_TIME_ZONE } from '@/shared/utilities/format'

export const assignmentStatuses = {
  draft: { label: 'Draft', tone: 'neutral' },
  assigned: { label: 'Assigned', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  submitted: { label: 'Done', tone: 'purple' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  reassigned: { label: 'Reassigned', tone: 'neutral' },
} as const

export type AssignmentStatus = keyof typeof assignmentStatuses
export type AssignmentType = 'inspection' | 'task'

export interface AssignmentListFilters {
  status: AssignmentStatus | 'all'
  search: string
  type: AssignmentType | ''
  division: string
  worker: string
}

export const defaultAssignmentListFilters: AssignmentListFilters = {
  status: 'all', search: '', type: '', division: '', worker: '',
}

export interface EstateDivisionPair {
  estateId: string
  divisionId: string
}

export interface AssignmentListRecord extends EstateDivisionPair {
  id: string
  title: string
  status: AssignmentStatus
  type?: AssignmentType | null
  worker?: { id: string; name?: string | null } | null
  dueDate?: string | null
  completedAt?: string | null
  archived?: boolean
}

export interface AssignmentListFixture {
  /** Exact pairs for this synthetic workspace. */
  scope: readonly EstateDivisionPair[]
  estates: readonly { id: string; name?: string | null }[]
  divisions: readonly (EstateDivisionPair & { name?: string | null; operationalStatus?: string | null })[]
  assignments: readonly AssignmentListRecord[]
  /** Fixed clock for the legacy fixture list cutoff. */
  referenceTime?: Date
}

export function pairKey({ estateId, divisionId }: EstateDivisionPair): string {
  return JSON.stringify([estateId, divisionId])
}

export function scopedAssignmentRecords<T extends AssignmentListRecord>({ scope, assignments }: {
  scope: readonly EstateDivisionPair[]
  assignments: readonly T[]
}) {
  const pairs = new Set(scope.map(pairKey))
  return assignments.filter((row) => pairs.has(pairKey(row)))
}

const fixtureListWindowMs = 24 * 60 * 60 * 1000

function archivedForFixtureList(row: AssignmentListRecord, referenceTime?: Date): boolean {
  if (row.status !== 'completed') return false
  const completedAt = parseAssignmentTimestamp(row.completedAt)
  const referenceMs = referenceTime?.getTime() ?? NaN
  if (completedAt === null || !Number.isFinite(referenceMs)) return row.archived === true
  return referenceMs >= completedAt + fixtureListWindowMs
}

export function scopedAssignmentList(fixture: AssignmentListFixture) {
  const pairs = new Set(fixture.scope.map(pairKey))
  const estates = new Map(fixture.estates.map(({ id, name }) => [id, name?.trim()]))
  const divisions = new Map(
    fixture.divisions.filter((division) => pairs.has(pairKey(division))).map((division) => [pairKey(division), division]),
  )
  const assignments = scopedAssignmentRecords(fixture).filter((row) => !archivedForFixtureList(row, fixture.referenceTime))

  return {
    estates: [...new Set(fixture.scope.map(({ estateId }) => estateId))].map((id) => {
      const name = estates.get(id)
      return name ? `${name} (${id})` : id
    }),
    divisions: [...new Map(fixture.scope.map((pair) => [pairKey(pair), pair]))].map(([key, pair]) => {
      const division = divisions.get(key)
      const name = division?.name?.trim()
      return {
        key,
        ...pair,
        label: name ? `${pair.divisionId} ${name}` : pair.divisionId,
        restricted: division?.operationalStatus === 'restricted',
      }
    }),
    assignments,
  }
}

const dueDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: DISPLAY_TIME_ZONE,
})

function validCalendarDate(value?: string | null): string | null {
  const calendarDate = value?.match(/^\d{4}-\d{2}-\d{2}(?=$|T)/)?.[0]
  if (!calendarDate) return null
  const calendarInstant = new Date(`${calendarDate}T00:00:00Z`)
  return Number.isFinite(calendarInstant.getTime()) && calendarInstant.toISOString().slice(0, 10) === calendarDate
    ? calendarDate : null
}

export function parseAssignmentTimestamp(value?: string | null): number | null {
  if (!value || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !validCalendarDate(value)) return null
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : null
}

export function formatAssignmentDueDate(value?: string | null, unavailable = '—'): string {
  const calendarDate = validCalendarDate(value)
  if (calendarDate && value === calendarDate) return dueDateFormatter.format(new Date(`${calendarDate}T00:00:00Z`))
  const timestamp = parseAssignmentTimestamp(value)
  return timestamp === null ? unavailable : dueDateFormatter.format(timestamp)
}
