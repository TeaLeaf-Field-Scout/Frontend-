import { matchRoutes } from 'react-router'
import { historyPath, queuePath } from '../../dev/reviewPreviewPaths'

export const assignmentSegment = 'assignments'
export const assignmentDetailSegment = `${assignmentSegment}/:assignmentId`
export const assignmentListPath = `${queuePath}/${assignmentSegment}`
// Two segments after the list keeps the entire single-segment Details ID space available.
const assignmentDraftRoot = `${assignmentSegment}/draft`
export const assignmentDraftSegment = `${assignmentDraftRoot}/new`
export const assignmentDraftPath = `${queuePath}/${assignmentDraftSegment}`
export const assignmentDraftEditSegment = `${assignmentDraftRoot}/:assignmentId/edit`
export const assignmentHistoryPath = `${historyPath}?section=assignments`
const detailRoutes = [{ path: `${queuePath}/${assignmentDetailSegment}` }]
const draftEditSuffix = '/edit'

function detailsPrefix() {
  return `${assignmentListPath}/`
}

function draftEditPrefix() {
  return `${queuePath}/${assignmentDraftRoot}/`
}

export function assignmentDetailPath(id: string): string | undefined {
  if (!id || id !== id.trim() || id === '.' || id === '..' || /[\\\p{Cc}\p{Surrogate}]/u.test(id)) return undefined
  const path = `${assignmentListPath}/${encodeURIComponent(id)}`
  return matchRoutes(detailRoutes, path)?.[0].params.assignmentId === id ? path : undefined
}

export function readAssignmentRouteIdentity(pathname: string): string | undefined {
  const prefix = detailsPrefix()
  if (!pathname.startsWith(prefix)) return undefined
  try {
    const id = decodeURIComponent(pathname.slice(prefix.length))
    // Check the raw spelling too, so the router cannot resolve a second spelling as an alias.
    return assignmentDetailPath(id) === pathname ? id : undefined
  } catch {
    return undefined
  }
}

export function assignmentDraftEditPath(id: string): string | undefined {
  const path = assignmentDetailPath(id)
  return path && `${draftEditPrefix()}${path.slice(detailsPrefix().length)}${draftEditSuffix}`
}

export function readAssignmentDraftEditIdentity(pathname: string): string | undefined {
  const prefix = draftEditPrefix()
  if (!pathname.startsWith(prefix) || !pathname.endsWith(draftEditSuffix)) return undefined
  const encodedId = pathname.slice(prefix.length, -draftEditSuffix.length)
  return readAssignmentRouteIdentity(detailsPrefix() + encodedId)
}
