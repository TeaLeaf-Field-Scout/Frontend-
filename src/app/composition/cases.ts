import { createCasesUseCases } from '@/features/cases'
import { createFixtureCasesAdapter } from '@/features/cases/fixtures'
import { createHttpCasesAdapter } from '@/features/cases/http'
import { createHttpClient } from '@/shared/api'

const useLiveCasesApi = import.meta.env.VITE_CASES_API === 'true'
const demo = !useLiveCasesApi && import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures'

const httpClient = createHttpClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  timeoutMs: 10_000,
  getAccessToken: () => null,
})

const adapter = useLiveCasesApi || !demo ? createHttpCasesAdapter(httpClient) : createFixtureCasesAdapter()

export const casesServices = {
  useCases: createCasesUseCases(adapter),
  demo,
}
