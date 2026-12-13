import type { TableSortState } from '@/shared/hooks'
import { REVIEW_STATUSES, type ReviewStatus } from '../domain/models'

type QueueFilters = {
  search: string
  division: string
  disease: string
  worker: string
  source: 'all' | 'task' | 'independent'
  captured: '30' | '7' | 'all'
}

export type ObservationQueueContext = QueueFilters & {
  tab: 'all' | ReviewStatus
  sort?: TableSortState
  page: number
}

export const defaultQueueFilters: QueueFilters = {
  search: '', division: 'all', disease: 'all', worker: 'all', source: 'all', captured: '30',
}

const queueKeys = new Set(['status', 'q', 'division', 'disease', 'worker', 'source', 'captured', 'sort', 'direction', 'page'])
const sortableColumns = ['observation', 'division', 'worker', 'status']

function decodeQueryPart(raw: string) {
  try {
    return decodeURIComponent(raw.replaceAll('+', ' '))
  } catch {
    return undefined
  }
}

export function readObservationQueueContext(search: string): ObservationQueueContext {
  const fields = new Map<string, string | undefined>()
  for (const field of search.replace(/^\?/, '').split('&')) {
    const separator = field.indexOf('=')
    const key = decodeQueryPart(separator === -1 ? field : field.slice(0, separator))
    if (key === undefined || !queueKeys.has(key)) continue
    fields.set(key, fields.has(key) || separator === -1 ? undefined : decodeQueryPart(field.slice(separator + 1)))
  }

  const source = fields.get('source')
  const captured = fields.get('captured')
  const columnId = sortableColumns.find((column) => column === fields.get('sort'))
  const direction = fields.get('direction')
  const page = fields.get('page') ?? ''
  const pageNumber = Number(page)
  return {
    tab: REVIEW_STATUSES.find((status) => status === fields.get('status')) ?? 'all',
    search: fields.get('q') ?? defaultQueueFilters.search,
    // Queue controls validate these IDs against the options in the loaded workspace.
    division: fields.get('division') || defaultQueueFilters.division,
    disease: fields.get('disease') || defaultQueueFilters.disease,
    worker: fields.get('worker') || defaultQueueFilters.worker,
    source: source === 'task' || source === 'independent' ? source : defaultQueueFilters.source,
    captured: captured === '7' || captured === 'all' ? captured : defaultQueueFilters.captured,
    sort: columnId && (direction === 'ascending' || direction === 'descending') ? { columnId, direction } : undefined,
    page: /^[1-9]\d*$/.test(page) && Number.isSafeInteger(pageNumber) ? pageNumber : 1,
  }
}

export function observationQueueSearch({ tab, search, division, disease, worker, source, captured, sort, page }: ObservationQueueContext) {
  const params = new URLSearchParams()
  if (tab !== 'all') params.set('status', tab)
  if (search) params.set('q', search)
  if (division !== defaultQueueFilters.division) params.set('division', division)
  if (disease !== defaultQueueFilters.disease) params.set('disease', disease)
  if (worker !== defaultQueueFilters.worker) params.set('worker', worker)
  if (source !== defaultQueueFilters.source) params.set('source', source)
  if (captured !== defaultQueueFilters.captured) params.set('captured', captured)
  if (sort) {
    params.set('sort', sort.columnId)
    params.set('direction', sort.direction)
  }
  if (page !== 1) params.set('page', String(page))
  return params.size ? `?${params}` : ''
}
