import { formatDateTime } from '@/shared/utilities/format'
import {
  parseAssignmentTimestamp, scopedAssignmentRecords,
  type AssignmentListFixture, type AssignmentListRecord,
} from './assignmentListModel'

export interface TaskRequirementSummary {
  inputs?: readonly { label: string; required?: boolean | null }[] | null
  photos?: { level?: string | null; minimum?: number | null } | null
  completionNotes?: string | null
}

export interface AssignmentReadRecord extends AssignmentListRecord {
  kind?: 'full' | 'summary'
  priority?: string | null
  instructions?: string | null
  createdAt?: string | null
  acceptedAt?: string | null
  submittedAt?: string | null
  taskCategoryId?: string | null
  taskRequirements?: TaskRequirementSummary | null
  inspectionRequirements?: readonly { section: string; fields: string }[] | null
  groupId?: string | null
  activity?: readonly string[] | null
}

export interface AssignmentReadFixture extends AssignmentListFixture {
  assignments: readonly AssignmentReadRecord[]
}

export const notRecorded = 'Not recorded'
export const assignmentUnavailableMessage = 'This assignment could not be uniquely resolved in the demo scope.'

export function recordedDateTime(timestamp: number | null): string {
  return timestamp === null ? notRecorded : formatDateTime(new Date(timestamp).toISOString())
}

export function scopedAssignmentIdentityIndex(fixture: AssignmentReadFixture) {
  const index = new Map<string, AssignmentReadRecord | null>()
  for (const row of scopedAssignmentRecords(fixture)) {
    index.set(row.id, index.has(row.id) ? null : row)
  }
  return index
}

export function assignmentDetails(fixture: AssignmentReadFixture, assignmentId: string) {
  const index = scopedAssignmentIdentityIndex(fixture)
  const record = index.get(assignmentId)
  if (!record) return null

  return {
    record,
    group: record.groupId?.trim()
      ? [...index.values()].filter((member): member is AssignmentReadRecord =>
        member !== null && member !== record && member.groupId === record.groupId,
      )
      : [],
  }
}

export function assignmentHistory(fixture: AssignmentReadFixture) {
  return [...scopedAssignmentIdentityIndex(fixture).values()]
    .filter((row): row is AssignmentReadRecord => row?.status === 'completed')
    .map((record) => ({ record, completedAt: parseAssignmentTimestamp(record.completedAt) }))
    .sort((a, b) => {
      if (a.completedAt === b.completedAt) return 0
      if (a.completedAt === null) return 1
      if (b.completedAt === null) return -1
      return b.completedAt - a.completedAt
    })
}

export function recordedWorker({ worker }: AssignmentReadRecord): string {
  return worker ? worker.name?.trim() || notRecorded : 'Not assigned'
}

export function recordedDivision(fixture: AssignmentReadFixture, row: AssignmentReadRecord): string {
  const division = fixture.divisions.find(({ estateId, divisionId }) => estateId === row.estateId && divisionId === row.divisionId)
  const name = division?.name?.trim()
  return name ? `${row.divisionId} · ${name}` : row.divisionId
}
