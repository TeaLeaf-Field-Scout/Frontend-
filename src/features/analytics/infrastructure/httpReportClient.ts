import { localReporting, localSessionExpired } from './localSession'
import { reportSchemas, type LoadedReport, type ReportName } from '../application/reportContracts'

import { AnalyticsHttpError } from '../application/reportPort'

/** The Vite development proxy owns the upstream address. Only a connected local Estate Overview export session supplies an explicit bearer. */
export async function readHttpReport(name: ReportName, params: URLSearchParams, signal: AbortSignal, estateCredential?: string): Promise<LoadedReport> {
  const query = params.size ? '?' + params.toString() : ''
  let response: Response
  try {
    response = await fetch('/api/v1/analytics/' + name + query, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]), credentials: localReporting ? 'same-origin' : 'omit',
      cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json', ...(name === 'estates' && estateCredential ? { Authorization: 'Bearer ' + estateCredential } : {}) },
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new AnalyticsHttpError(0, 'The local Analytics API could not be reached.')
  }
  if (!response.ok) {
    if (localReporting && response.status === 401) window.dispatchEvent(new Event(localSessionExpired))
    const body: unknown = await response.json().catch(() => null)
    const message = (body as { error?: { message?: unknown } } | null)?.error?.message
    throw new AnalyticsHttpError(response.status, typeof message === 'string' ? message : 'The Analytics report is unavailable.')
  }
  const body: unknown = await response.json().catch(() => null)
  const report = reportSchemas[name].safeParse(body)
  if (!report.success) throw new AnalyticsHttpError(502, 'The Analytics API returned an unexpected report format.')
  // The discriminant and validator both use the same route key.
  return { name, data: report.data } as LoadedReport
}
