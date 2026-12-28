import { useToast, type ToastApi } from '@/shared/components'

const noopToast: ToastApi = {
  show: () => '',
  dismiss: () => {},
}

/**
 * Preserves the strict `<ToastProvider>` requirement in development and production,
 * while allowing isolated read-only unit test harnesses (`MODE === 'test'`) that omit
 * `<ToastProvider>` to mount Review pages without throwing.
 */
export function useSafeToast(): ToastApi {
  try {
    return useToast()
  } catch (error) {
    if (
      import.meta.env.MODE === 'test' &&
      error instanceof Error &&
      error.message.includes('<ToastProvider>')
    ) {
      return noopToast
    }
    throw error
  }
}
