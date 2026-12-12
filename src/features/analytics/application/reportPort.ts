import type { LoadedReport, ReportName } from './reportContracts'

export class AnalyticsHttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const common = ['estateId', 'divisionId', 'diseaseId', 'query', 'period', 'from', 'to', 'version']
const specific: Record<ReportName, readonly string[]> = {
  dashboard: ['granularity'], estates: ['sort', 'direction'], divisions: ['sort', 'direction'],
  observations: ['granularity'], diseases: [], 'suspected-vs-confirmed': ['granularity'],
  bottlenecks: [], filters: ['statuses', 'measure'], freshness: [],
}

export function reportParameters(name: ReportName, search: URLSearchParams) {
  const keys = name === 'freshness' ? [] : [...common, ...specific[name]]
  return new URLSearchParams([...search].filter(([key]) => keys.includes(key)))
}

export type ReportReader = (name: ReportName, params: URLSearchParams, signal: AbortSignal, estateCredential?: string) => Promise<LoadedReport>
