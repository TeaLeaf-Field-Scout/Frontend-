import { CORRECTION_STATUSES } from '../domain/models'

export const queuePath = '/dev/reviews'
export const dashboardPath = `${queuePath}/dashboard`
export const correctionQueueSegment = 'corrections'
export const correctionQueuePath = `${queuePath}/${correctionQueueSegment}`
export const referralsSegment = 'referrals'
export const referralsPath = `${queuePath}/${referralsSegment}`
export const quarantineSegment = 'quarantine'
export const quarantinePath = `${queuePath}/${quarantineSegment}`
export const observationSegment = 'observations'
export const observationPath = `${queuePath}/${observationSegment}`

function queueStatus(search: string): string {
  const status = new URLSearchParams(search).get('status')
  return status ? `?${new URLSearchParams({ status })}` : ''
}

function observation(id: string, search = ''): string {
  return `${observationPath}/${encodeURIComponent(id)}${queueStatus(search)}`
}

function correction(id: string): string {
  return `${correctionQueuePath}/${encodeURIComponent(id)}`
}

export const reviewPreviewPaths = {
  queue: (search = '') => `${queuePath}${queueStatus(search)}`,
  observation,
  compare: (id: string, search = '') => `${observation(id)}/compare${queueStatus(search)}`,
  correctionQueue: (search = '') => `${correctionQueuePath}${correctionStatus(search)}`,
  correction: (id: string, search = '') => `${correction(id)}${correctionStatus(search)}`,
  correctionCompare: (id: string, search = '') => `${correction(id)}/compare${correctionStatus(search)}`,
}

function correctionStatus(search: string): string {
  const status = new URLSearchParams(search).get('status')
  const validStatus = CORRECTION_STATUSES.find((value) => value === status)
  return validStatus ? `?status=${validStatus}` : ''
}
