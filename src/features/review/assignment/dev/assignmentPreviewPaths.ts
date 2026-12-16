import { matchRoutes } from 'react-router'
import { historyPath, queuePath } from '../../dev/reviewPreviewPaths'

export const assignmentSegment = 'assignments'
export const assignmentDetailSegment = `${assignmentSegment}/:assignmentId`
export const assignmentListPath = `${queuePath}/${assignmentSegment}`
// Two segments after the list keeps the entire single-segment Details ID space available.
export const assignmentDraftSegment = `${assignmentSegment}/draft/new`
export const assignmentDraftPath = `${queuePath}/${assignmentDraftSegment}`
export const assignmentHistoryPath = `${historyPath}?section=assignments`
const detailRoutes = [{ path: `${queuePath}/${assignmentDetailSegment}` }]

export function assignmentDetailPath(id: string): string | undefined {
  if (!id || id !== id.trim() || id === '.' || id === '..' || /[\\\p{Cc}\p{Surrogate}]/u.test(id)) return undefined
  const path = `${assignmentListPath}/${encodeURIComponent(id)}`
  return matchRoutes(detailRoutes, path)?.[0].params.assignmentId === id ? path : undefined
}

export function readAssignmentRouteIdentity(pathname: string): string | undefined {
  const prefix = `${assignmentListPath}/`
  if (!pathname.startsWith(prefix)) return undefined
  try {
    const id = decodeURIComponent(pathname.slice(prefix.length))
    // Check the raw spelling too, so the router cannot resolve a second spelling as an alias.
    return assignmentDetailPath(id) === pathname ? id : undefined
  } catch {
    return undefined
  }
}
