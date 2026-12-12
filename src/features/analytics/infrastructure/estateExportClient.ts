import type { ReportName } from '../application/reportContracts'
import { localReporting, localSessionExpired } from './localSession'
import { EstateExportError, fileTypes, safeExportFilename, type EstateExportRequest } from '../application/estateExport'

const estateEndpoint = '/api/v1/analytics/estates/export'
const correlation = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : undefined

export async function downloadEstateExport(body: EstateExportRequest, credential: string, signal: AbortSignal, name: ReportName = 'estates') {
  const expected = fileTypes[body.format]
  const requestId = crypto.randomUUID()
  let authentication: Record<string, string> = { Authorization: 'Bearer ' + credential }
  if (localReporting) {
    const response = await fetch('/api/v1/local-auth/session', { cache:'no-store', redirect:'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) })
      .catch(() => null)
    if (response?.status === 401) {
      window.dispatchEvent(new Event(localSessionExpired))
      throw new EstateExportError('AUTHENTICATION_REQUIRED')
    }
    const profile = response?.ok ? await response.json().catch(() => null) as { csrfToken?: unknown } | null : null
    if (!profile || typeof profile.csrfToken !== 'string' || !/^[a-f0-9]{64}$/.test(profile.csrfToken)) {
      throw new EstateExportError('EXPORT_UNAVAILABLE')
    }
    authentication = { 'x-tealeaf-csrf': profile.csrfToken }
  }
  let response: Response
  try {
    const endpoint = name === 'estates' ? estateEndpoint : '/api/v1/analytics/reports/' + name + '/export'
    response = await fetch(endpoint, {
      method: 'POST', credentials: localReporting ? 'same-origin' : 'omit', cache: 'no-store', redirect: 'error',
      headers: { ...authentication, 'Content-Type': 'application/json', Accept: expected.media + ', application/json', 'x-correlation-id': requestId },
      body: JSON.stringify(body), signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    })
  } catch { throw new EstateExportError('NETWORK_UNCERTAIN', requestId) }
  const reference = correlation(response.headers.get('x-correlation-id')) ?? requestId
  const media = response.headers.get('content-type')?.split(';', 1)[0].toLowerCase()
  if (response.status !== 200) {
    if (localReporting && response.status === 401) window.dispatchEvent(new Event(localSessionExpired))
    const data: unknown = media === 'application/json' ? await response.json().catch(() => null) : null
    const error = (data as { error?: { code?: unknown; correlationId?: unknown } } | null)?.error
    const statusCode = response.status === 409 ? 'SNAPSHOT_EXPIRED'
      : response.status === 401 ? 'AUTHENTICATION_REQUIRED' : response.status === 403 ? 'FORBIDDEN' : 'NETWORK_UNCERTAIN'
    throw new EstateExportError(typeof error?.code === 'string' ? error.code : statusCode, correlation(error?.correlationId) ?? reference)
  }
  const fail = () => new EstateExportError('INVALID_ARTIFACT', reference)
  const lengthHeader = response.headers.get('content-length')
  if (media !== expected.media || !response.body || (lengthHeader !== null && (!/^\d+$/.test(lengthHeader) || Number(lengthHeader) > expected.limit || Number(lengthHeader) === 0))) {
    await response.body?.cancel().catch(() => undefined)
    throw fail()
  }
  const stream = response.body.getReader()
  const chunks: ArrayBuffer[] = []
  let size = 0
  try {
    for (;;) {
      const chunk = await stream.read()
      if (chunk.done) break
      size += chunk.value.length
      if (size > expected.limit) { await stream.cancel(); throw fail() }
      chunks.push(new Uint8Array(chunk.value).buffer)
    }
  } catch (error) {
    throw error instanceof EstateExportError ? error : new EstateExportError('NETWORK_UNCERTAIN', reference)
  } finally { stream.releaseLock() }
  const blob = new Blob(chunks, { type: expected.media })
  if (!size || (lengthHeader !== null && Number(lengthHeader) !== size) ||
      await blob.slice(0, expected.signature.length).text() !== expected.signature) throw fail()
  return { blob, filename: safeExportFilename(response.headers.get('content-disposition'), body.format) }
}
