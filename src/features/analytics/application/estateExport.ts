import type { ReportName } from './reportContracts'
import { reportParameters } from './reportPort'

export type ExportFormat = 'pdf' | 'xlsx'
export type EstateExportRequest = { format: ExportFormat; version: string; viewToken: string; filters: Record<string, string> }
export type EstateExportSender = (body: EstateExportRequest, credential: string, signal: AbortSignal, name?: ReportName) => Promise<{blob: Blob; filename: string}>
export const fileTypes = {
  pdf: { media: 'application/pdf', limit: 2 * 1024 * 1024, signature: '%PDF-', fallback: 'estate-overview.pdf' },
  xlsx: { media: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', limit: 512 * 1024, signature: 'PK\x03\x04', fallback: 'estate-overview.xlsx' },
} as const

export class EstateExportError extends Error {
  readonly code: string
  readonly correlationId?: string
  constructor(code: string, correlationId?: string) {
    super(code)
    this.code = code
    this.correlationId = correlationId
  }
}

export function estateExportRequest(format: ExportFormat, version: string, viewToken: string | undefined, applied: URLSearchParams, name: ReportName = 'estates'): EstateExportRequest {
  if (!viewToken) throw new EstateExportError('SNAPSHOT_EXPIRED')
  const filters = reportParameters(name, applied)
  if (name === 'estates' && filters.get('query')?.trim()) throw new EstateExportError('UNSUPPORTED_SEARCH')
  if (name === 'estates') filters.delete('query')
  filters.delete('cursor')
  filters.delete('limit')
  filters.delete('version')
  // Ambiguous duplicate values should never be reduced to a broader request.
  if ([...filters.keys()].some(key => filters.getAll(key).length !== 1)) throw new EstateExportError('VALIDATION_ERROR')
  return { format, version, viewToken, filters: Object.fromEntries(filters) }
}

const feedback: Record<string, string> = {
  SNAPSHOT_EXPIRED: 'Refresh and review the displayed report before exporting again.',
  UNSUPPORTED_SEARCH: 'Clear the applied division-name search and refresh the report before exporting.',
  VALIDATION_ERROR: 'Review the report filters and refresh before requesting an export.',
  AUTHENTICATION_REQUIRED: 'Connect a valid synthetic export session to continue.',
  FORBIDDEN: 'This export session does not have access to the selected report scope.',
  EXPORT_EMPTY: 'No matching data is available to export.',
  UNSUPPORTED_EXPORT_TEXT: 'The PDF font cannot display some report text. You can choose Excel explicitly.',
  REQUEST_TOO_LARGE: 'The export request exceeds the allowed size.',
  EXPORT_LIMIT_EXCEEDED: 'Narrow the applied filters and review the report before exporting again.',
  EXPORT_RATE_LIMITED: 'The export limit was reached. Wait before starting another export.',
  EXPORT_BUSY: 'Exports are busy. Try again later.',
  INTERNAL_ERROR: 'The report could not be rendered.',
  EXPORT_UNAVAILABLE: 'Local report export is unavailable.',
  ANALYTICS_UNAVAILABLE: 'The reporting data is currently unavailable.',
  AUDIT_UNAVAILABLE: 'The export could not be recorded. No download was started.',
  AUDIT_COMMIT_UNCERTAIN: 'The export could not be confirmed. Contact the local administrator to reconcile the audit before trying again.',
  NETWORK_UNCERTAIN: 'The connection ended before the export could be confirmed. Reconcile the audit with the local administrator before trying again.',
  INVALID_ARTIFACT: 'The response could not be downloaded safely. Reconcile the audit with the local administrator before trying again.',
}
export function exportFeedback(error: EstateExportError) {
  return (Object.hasOwn(feedback, error.code) ? feedback[error.code] : 'The export outcome is unavailable. Reconcile the audit before trying again.')
    + (error.correlationId ? ' Reference: ' + error.correlationId + '.' : '')
}
export function needsReconciliation(error: EstateExportError) {
  return !Object.hasOwn(feedback, error.code) || ['AUDIT_COMMIT_UNCERTAIN', 'NETWORK_UNCERTAIN', 'INVALID_ARTIFACT'].includes(error.code)
}

export function safeExportFilename(header: string | null, format: ExportFormat) {
  const name = /^attachment;\s*filename="([A-Za-z0-9][A-Za-z0-9_-]{0,95}\.(?:pdf|xlsx))"$/i.exec(header ?? '')?.[1]
  return name?.toLowerCase().endsWith('.' + format) ? name : fileTypes[format].fallback
}

export function initiateReportDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  try { document.body.append(anchor); anchor.click() }
  finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1_000) }
}
