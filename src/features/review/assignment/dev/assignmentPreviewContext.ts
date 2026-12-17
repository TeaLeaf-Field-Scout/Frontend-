import type { BreadcrumbItem } from '@/shared/components'
import { dashboardPath } from '../../dev/reviewPreviewPaths'
import { assignmentStatuses, type AssignmentListFilters } from '../presentation/assignmentListModel'
import { assignmentHistoryPath, assignmentListPath } from './assignmentPreviewPaths'

function uniqueParam(params: URLSearchParams, key: string): string {
  const values = params.getAll(key)
  return values.length === 1 ? values[0] : ''
}

export function readAssignmentFilters(search: string): AssignmentListFilters {
  const params = new URLSearchParams(search)
  const status = uniqueParam(params, 'status')
  const type = uniqueParam(params, 'type')
  return {
    status: Object.hasOwn(assignmentStatuses, status) ? status as AssignmentListFilters['status'] : 'all',
    search: uniqueParam(params, 'q'),
    type: type === 'inspection' || type === 'task' ? type : '',
    division: uniqueParam(params, 'division'),
    worker: uniqueParam(params, 'worker'),
  }
}

export function assignmentFilterSearch({ status, search, type, division, worker }: AssignmentListFilters): string {
  const params = new URLSearchParams()
  if (status !== 'all') params.set('status', status)
  if (search) params.set('q', search)
  if (type) params.set('type', type)
  if (division) params.set('division', division)
  if (worker) params.set('worker', worker)
  return params.size ? `?${params}` : ''
}

export function showsAssignmentHistory(search: string): boolean {
  return uniqueParam(new URLSearchParams(search), 'section') === 'assignments'
}

export const assignmentHistoryOrigin = '?from=history'

export function assignmentDetailsSearch(search: string) {
  return search === assignmentHistoryOrigin ? assignmentHistoryOrigin : assignmentFilterSearch(readAssignmentFilters(search))
}

export function assignmentListReturnPath(search: string) {
  return assignmentListPath + assignmentFilterSearch(readAssignmentFilters(search))
}

export function assignmentReturnLink(search: string) {
  return search === assignmentHistoryOrigin
    ? { label: 'Back to Assignment History', to: assignmentHistoryPath }
    : { label: 'Back to Fieldwork Assignments', to: assignmentListReturnPath(search) }
}

export function assignmentDetailsBreadcrumbs(search: string): BreadcrumbItem[] {
  return [
    { label: 'Review', to: dashboardPath },
    search === assignmentHistoryOrigin
      ? { label: 'Assignment History', to: assignmentHistoryPath }
      : { label: 'Fieldwork Assignments', to: assignmentReturnLink(search).to },
    { label: 'Assignment Details' },
  ]
}

export function assignmentDraftBreadcrumbs(search: string): BreadcrumbItem[] {
  return [
    { label: 'Review', to: dashboardPath },
    { label: 'Fieldwork Assignments', to: assignmentListReturnPath(search) },
    { label: 'Assignment Draft Preview' },
  ]
}

export const assignmentDraftEditTitle = 'Assignment Draft Edit Preview'

export function assignmentDraftEditBreadcrumbs(search: string): BreadcrumbItem[] {
  return [
    ...assignmentDetailsBreadcrumbs(search).slice(0, -1),
    { label: assignmentDraftEditTitle },
  ]
}
