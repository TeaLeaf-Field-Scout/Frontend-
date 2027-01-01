import { createCasesUseCases } from '@/features/cases'
import { createFixtureCasesAdapter } from '@/features/cases/fixtures'
import { createHttpCasesAdapter } from '@/features/cases/http'
import { createHttpClient } from '@/shared/api'

const HTTP_TIMEOUT_MS = 10_000
const LIVE_CASES_API_FLAG = 'true'
const FIXTURES_DATA_SOURCE = 'fixtures'

const useLiveCasesApi = import.meta.env.VITE_CASES_API === LIVE_CASES_API_FLAG
const casesApiBaseUrl =
  import.meta.env.VITE_CASES_API_URL ??
  import.meta.env.VITE_API_BASE_URL ??
  ''
const demo =
  !useLiveCasesApi &&
  import.meta.env.DEV &&
  import.meta.env.VITE_DATA_SOURCE === FIXTURES_DATA_SOURCE

const httpClient = createHttpClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  timeoutMs: HTTP_TIMEOUT_MS,
  getAccessToken: () => null,
})

const adapter =
  useLiveCasesApi || !demo
    ? createHttpCasesAdapter(httpClient, {
        baseUrl: casesApiBaseUrl,
        getAccessToken: () => null,
        useDevHeaders: import.meta.env.DEV && useLiveCasesApi,
      })
    : createFixtureCasesAdapter()

/** Composed Cases module services injected by CasesShell. */
export const casesServices = {
  useCases: createCasesUseCases(adapter),
  demo,
}
