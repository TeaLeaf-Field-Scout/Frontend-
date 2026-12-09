import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isAppError, type AppErrorKind } from '@/shared/api'

/** Errors where repeating the same request cannot help. */
const NOT_RETRYABLE: readonly AppErrorKind[] = [
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'validation',
  'cancelled',
  'contract_pending',
  'contract_mismatch',
]

export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isAppError(error) && NOT_RETRYABLE.includes(error.kind)) return false
  return failureCount < 2
}

/** Feature composition can supply a callback for unauthorized requests. */
export function createQueryClient(onUnauthorized?: () => void): QueryClient {
  const handle = (error: unknown) => {
    if (isAppError(error) && error.kind === 'unauthorized') onUnauthorized?.()
  }
  return new QueryClient({
    queryCache: new QueryCache({ onError: handle }),
    mutationCache: new MutationCache({ onError: handle }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  })
}
