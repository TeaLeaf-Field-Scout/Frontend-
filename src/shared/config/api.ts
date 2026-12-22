const services = {
  identity: 'VITE_IDENTITY_API_URL',
  capture: 'VITE_CAPTURE_API_URL',
  review: 'VITE_REVIEW_API_URL',
  cases: 'VITE_CASES_API_URL',
  analytics: 'VITE_ANALYTICS_API_URL',
} as const

export type ApiService = keyof typeof services
type ApiEnvironment = Pick<ImportMetaEnv, typeof services[ApiService] | 'PROD'>

export const identityPaths = {
  login: '/api/v1/auth/login',
  health: '/api/v1/health',
  databaseHealth: '/api/v1/health/database',
} as const

/** Resolve only the requested service. Pending and fixture adapters need no live origin. */
export function apiOrigin(service: ApiService, env: ApiEnvironment = import.meta.env): string {
  const key = services[service]
  const value = env[key]?.trim()
  if (!value) throw new Error(`${key} is required for live ${service} requests.`)
  const invalid = new Error(`${key} must be an HTTP(S) origin without credentials, query or fragment.`)
  if (!/^https?:\/\/[^/]/i.test(value) || /[?#\\\s]/.test(value)) throw invalid
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw invalid
  }
  const path = url.pathname.replace(/\/+$/, '')
  if (url.username || url.password || (path && !(service === 'identity' && path === '/api/v1'))) {
    throw invalid
  }
  if (env.PROD && /^(?:localhost\.?|127\..*|\[::1\]|0\.0\.0\.0)$/.test(url.hostname)) {
    throw new Error(`${key} must use a deployed origin in production.`)
  }
  return url.origin
}
