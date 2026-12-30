import { matchRoutes } from 'react-router'
import { CORRECTION_STATUSES } from '../domain/models'
import type { QuarantineItem, Referral } from '../domain/models'
import { observationQueueSearch, readObservationQueueContext } from './observationQueueContext'

export const queuePath = '/dev/reviews'
export const dashboardPath = `${queuePath}/dashboard`
export const correctionQueueSegment = 'corrections'
export const correctionQueuePath = `${queuePath}/${correctionQueueSegment}`
export const referralsSegment = 'referrals'
export const referralsPath = `${queuePath}/${referralsSegment}`
export const quarantineSegment = 'quarantine'
export const quarantinePath = `${queuePath}/${quarantineSegment}`
export const divisionQuarantineSegment = 'division-quarantine'
export const divisionQuarantinePath = `${queuePath}/${divisionQuarantineSegment}`
export const divisionQuarantineNewSegment = `${divisionQuarantineSegment}/new`
export const divisionQuarantineNewPath = `${queuePath}/${divisionQuarantineNewSegment}`
export const divisionQuarantineDetailSegment = `${divisionQuarantineSegment}/:quarantineId`
export const quarantineAssignmentNewSegment = `${divisionQuarantineSegment}/:quarantineId/assignments/new`
export const historySegment = 'history'
export const historyPath = `${queuePath}/${historySegment}`
export const observationSegment = 'observations'
export const observationPath = `${queuePath}/${observationSegment}`
const observationLinkRoutes = [{ path: `${observationPath}/:observationId` }]
const observationEvidenceRoutes = [{ path: `${observationPath}/:observationId/evidence` }]
const correctionLinkRoutes = [{ path: `${correctionQueuePath}/:correctionId` }]

function queueSearch(search: string) {
  return observationQueueSearch(readObservationQueueContext(search))
}

function observation(id: string, search = ''): string {
  return `${observationPath}/${encodeURIComponent(id)}${queueSearch(search)}`
}

export function observationLinkPath(id: string) {
  // Browsers normalize dot segments, and encodeURIComponent rejects lone surrogates.
  if (id === '.' || id === '..' || /\p{Surrogate}/u.test(id)) return undefined
  const path = observation(id)
  // Only link when the router returns the exact recorded ID, including any literal percent signs.
  return matchRoutes(observationLinkRoutes, path)?.[0].params.observationId === id ? path : undefined
}

export function observationEvidencePath(observationId: string, revisionId: string, search = '') {
  if (!observationId.trim() || observationId !== observationId.trim() || !revisionId.trim()
    || revisionId !== revisionId.trim() || /\p{Surrogate}/u.test(revisionId)) return undefined
  const observation = observationLinkPath(observationId)
  if (!observation) return undefined
  const path = `${observation}/evidence`
  if (matchRoutes(observationEvidenceRoutes, path)?.[0].params.observationId !== observationId) return undefined
  const params = new URLSearchParams(queueSearch(search))
  params.set('revision', revisionId)
  return `${path}?${params}`
}

function correction(id: string): string {
  return `${correctionQueuePath}/${encodeURIComponent(id)}`
}

export function correctionLinkPath(id: string, search = '') {
  if (id === '.' || id === '..' || /\p{Surrogate}/u.test(id)) return undefined
  const path = correction(id)
  return matchRoutes(correctionLinkRoutes, path)?.[0].params.correctionId === id
    ? `${path}${correctionStatus(search)}` : undefined
}

export const reviewPreviewPaths = {
  referrals: (search = '') => `${referralsPath}${referralSearch(search)}`,
  expertDiagnosis: (id: string, search = '') => `${referralsPath}/${encodeURIComponent(id)}/diagnosis${referralSearch(search)}`,
  quarantineRecord: (id: string) => `${quarantinePath}/${encodeURIComponent(id)}`,
  divisionQuarantineNew: (params?: { estate?: string; division?: string }) => {
    const query = new URLSearchParams()
    if (params?.estate) query.set('estate', params.estate)
    if (params?.division) query.set('division', params.division)
    const suffix = query.toString()
    return suffix ? `${divisionQuarantineNewPath}?${suffix}` : divisionQuarantineNewPath
  },
  divisionQuarantine: (id: string) => `${divisionQuarantinePath}/${encodeURIComponent(id)}`,
  quarantineAssignmentNew: (id: string) => `${divisionQuarantinePath}/${encodeURIComponent(id)}/assignments/new`,
  queue: (search = '') => `${queuePath}${queueSearch(search)}`,
  observation,
  decision: (id: string, kind: 'verify' | 'flag' | 'request-correction' | 'refer', search = '') =>
    `${observation(id)}/${kind === 'request-correction' ? 'correction' : kind}${queueSearch(search)}`,
  compare: (id: string, search = '') => `${observation(id)}/compare${queueSearch(search)}`,
  correctionQueue: (search = '') => `${correctionQueuePath}${correctionStatus(search)}`,
  correction: (id: string, search = '') => `${correction(id)}${correctionStatus(search)}`,
  correctionCompare: (id: string, search = '') => `${correction(id)}/compare${correctionStatus(search)}`,
  correctionApprove: (id: string, search = '') => `${correction(id)}/approve${correctionStatus(search)}`,
  correctionReject: (id: string, search = '') => `${correction(id)}/reject${correctionStatus(search)}`,
}

export function divisionQuarantineLinkPath(id: unknown): string | undefined {
  return isPreviewRecordId(id) && id !== 'new' ? reviewPreviewPaths.divisionQuarantine(id) : undefined
}

export function resolvePreviewQuarantineRecord(records: readonly QuarantineItem[], id: unknown) {
  if (!isPreviewRecordId(id)) return undefined
  const matches = records.filter((record) => record.id === id)
  return matches.length === 1 ? matches[0] : undefined
}

export function resolvePreviewReferral(referrals: readonly Referral[], id: unknown) {
  if (!isPreviewRecordId(id)) return undefined
  const matches = referrals.filter((referral) => referral.id === id)
  return matches.length === 1 ? matches[0] : undefined
}

export function isPreviewRecordId(id: unknown): id is string {
  // A record link must round-trip as a single, unambiguous route segment.
  return typeof id === 'string' && !!id && id === id.trim() && id !== '.' && id !== '..' && !/[/\\%\p{Surrogate}]/u.test(id)
}

export function readReferralContext(search: string) {
  const fields = new Map<string, string | undefined>()
  for (const field of search.replace(/^\?/, '').split('&')) {
    const separator = field.indexOf('=')
    const rawKey = separator === -1 ? field : field.slice(0, separator)
    let key: string
    try {
      key = decodeURIComponent(rawKey.replaceAll('+', ' '))
    } catch {
      continue
    }
    if (key !== 'sent' && key !== 'selected') continue
    let value: string | undefined
    if (!fields.has(key) && separator !== -1) {
      try {
        const decoded = decodeURIComponent(field.slice(separator + 1).replaceAll('+', ' '))
        if (isPreviewRecordId(decoded)) value = decoded
      } catch {
        // An invalid encoding cannot select a recorded referral.
      }
    }
    fields.set(key, value)
  }
  return { sent: fields.get('sent'), selected: fields.get('selected') }
}

export function referralSearch(search: string, selected?: string): string {
  const context = readReferralContext(search)
  const params = new URLSearchParams()
  if (context.sent) params.set('sent', context.sent)
  const selection = selected ?? context.selected
  if (isPreviewRecordId(selection)) params.set('selected', selection)
  return params.size ? `?${params}` : ''
}

function correctionStatus(search: string): string {
  const status = new URLSearchParams(search).get('status')
  const validStatus = CORRECTION_STATUSES.find((value) => value === status)
  return validStatus ? `?status=${validStatus}` : ''
}
