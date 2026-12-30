import { formatDateTime } from '@/shared/utilities/format'
import {
  parseAssignmentTimestamp, scopedAssignmentRecords,
  type AssignmentListFixture, type AssignmentListRecord, type AssignmentStatus,
} from './assignmentListModel'

export interface TaskRequirementSummary {
  inputs?: readonly { label: string; required?: boolean | null }[] | null
  photos?: { level?: string | null; minimum?: number | null } | null
  completionNotes?: string | null
}

export interface AssignmentActivityRecord {
  id: string
  assignmentId: string
  divisionId: string
  estateId: string
  worker?: { id: string; name?: string | null } | null
  activity: 'created' | 'updated' | 'assigned' | 'cancelled' | 'completed'
  status: AssignmentStatus
  occurredAt?: string | null
  note?: string | null
}

export interface AssignmentReadRecord extends AssignmentListRecord {
  kind?: 'full' | 'summary'
  priority?: string | null
  instructions?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  cancelledAt?: string | null
  acceptedAt?: string | null
  submittedAt?: string | null
  version?: number
  observationIds?: readonly string[] | null
  quarantineId?: string | null
  taskCategoryId?: string | null
  taskRequirements?: TaskRequirementSummary | null
  inspectionRequirements?: readonly { section: string; fields: string }[] | null
  groupId?: string | null
  activity?: readonly string[] | null
}

export interface AssignmentReadFixture extends AssignmentListFixture {
  assignments: readonly AssignmentReadRecord[]
  historyEntries?: readonly AssignmentActivityRecord[]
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

export interface AssignmentHistoryRow {
  rowKey: string
  record: AssignmentReadRecord
  activity: 'created' | 'updated' | 'assigned' | 'cancelled' | 'completed'
  timestamp: number | null
  dateLabel?: string
}

const HISTORY_ACTIVITY_LABEL: Record<AssignmentHistoryRow['activity'], string> = {
  created: 'Assignment created',
  updated: 'Assignment updated',
  assigned: 'Assignment allocated',
  cancelled: 'Assignment cancelled',
  completed: 'Assignment completed',
}

export function assignmentHistoryActivityLabel(activity: AssignmentHistoryRow['activity']): string {
  return HISTORY_ACTIVITY_LABEL[activity]
}

export function assignmentHistory(fixture: AssignmentReadFixture): AssignmentHistoryRow[] {
  const index = scopedAssignmentIdentityIndex(fixture)
  const completedRows: AssignmentHistoryRow[] = [...index.values()]
    .filter((row): row is AssignmentReadRecord => row?.status === 'completed' || row?.status === 'cancelled')
    .filter((row) => row.status === 'completed' || Boolean(row.cancelledAt))
    .map((record) => {
      const activity = record.status === 'cancelled' ? 'cancelled' : 'completed'
      const rawDate = record.status === 'cancelled' ? record.cancelledAt : record.completedAt
      return {
        rowKey: `record:${record.id}:${activity}`,
        record,
        activity,
        completedAt: parseAssignmentTimestamp(record.completedAt),
        timestamp: parseAssignmentTimestamp(rawDate),
      }
    })

  const recordedEntries = (fixture.historyEntries ?? []).flatMap((entry): AssignmentHistoryRow[] => {
    const record = index.get(entry.assignmentId)
    if (!record) return []
    if (
      (entry.activity === 'cancelled' && record.status === 'cancelled' && record.cancelledAt === entry.occurredAt) ||
      (entry.activity === 'completed' && record.status === 'completed' && record.completedAt === entry.occurredAt)
    ) {
      return []
    }
    return [
      {
        rowKey: `entry:${entry.id}`,
        record: entry.worker !== undefined ? { ...record, worker: entry.worker } : record,
        activity: entry.activity,
        timestamp: parseAssignmentTimestamp(entry.occurredAt),
      },
    ]
  })

  return [...recordedEntries, ...completedRows].sort((a, b) => {
    if (a.timestamp === b.timestamp) return 0
    if (a.timestamp === null) return 1
    if (b.timestamp === null) return -1
    return b.timestamp - a.timestamp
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
