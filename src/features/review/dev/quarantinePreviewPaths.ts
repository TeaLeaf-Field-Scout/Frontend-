import { assignmentDetailPath } from '../assignment/dev/assignmentPreviewPaths'
import { dashboardPath, divisionQuarantinePath, divisionQuarantineSegment, isPreviewRecordId } from './reviewPreviewPaths'

export const quarantineDetailSegment = `${divisionQuarantineSegment}/:quarantineId`
export const quarantineAssignmentFormSegment = `${quarantineDetailSegment}/assignment/new`
export const quarantineAssignmentDetailSegment = `${quarantineDetailSegment}/assignments/:assignmentId`
export const quarantineAssignmentHistorySegment = `${quarantineAssignmentDetailSegment}/history`

export function quarantineDetailPath(id: unknown) {
  return isPreviewRecordId(id) && !/\p{Cc}/u.test(id) ? `${divisionQuarantinePath}/${encodeURIComponent(id)}` : undefined
}

export function quarantineAssignmentFormPath(id: string) {
  const detail = quarantineDetailPath(id)
  return detail && `${detail}/assignment/new`
}

export function quarantineAssignmentDetailPath(id: string, assignmentId: string) {
  const detail = quarantineDetailPath(id)
  return detail && typeof assignmentId === 'string' && assignmentDetailPath(assignmentId)
    ? `${detail}/assignments/${encodeURIComponent(assignmentId)}` : undefined
}

export function quarantineAssignmentHistoryPath(id: string, assignmentId: string) {
  const detail = quarantineAssignmentDetailPath(id, assignmentId)
  return detail && `${detail}/history`
}

export function quarantineBreadcrumbs(quarantineId: string | undefined, page: 'detail' | 'form' | 'assignment' | 'history', assignmentId?: string) {
  const detail = quarantineDetailPath(quarantineId)
  return [
    { label: 'Review', to: dashboardPath },
    { label: 'Division Operational Quarantine', to: divisionQuarantinePath },
    { label: 'Quarantine Details', to: page === 'detail' ? undefined : detail },
    ...(page === 'form' ? [{ label: 'Quarantine Assignment Preview' }] : []),
    ...(page === 'assignment' || page === 'history' ? [{ label: 'Assignment Details', to: page === 'history' && quarantineId && assignmentId ? quarantineAssignmentDetailPath(quarantineId, assignmentId) : undefined }] : []),
    ...(page === 'history' ? [{ label: 'Assignment History' }] : []),
  ]
}
