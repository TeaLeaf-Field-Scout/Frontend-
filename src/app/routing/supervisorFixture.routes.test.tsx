import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DEVELOPMENT_PASSWORD } from '@/features/identity/infrastructure/developmentAccounts'

vi.mock('@/features/review/presentation/services/queries', () => ({
  useReviewWorkspace: () => ({
    isPending: false,
    isError: false,
    data: {
      estates: [],
      divisions: [],
      observations: [],
      corrections: [],
      referrals: [],
      quarantine: [],
      divisionQuarantines: [],
    },
  }),
}))

describe('Supervisor fixture-mode landing route', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('redirects SUPERVISOR from /home to /reviews/dashboard and renders Supervisor Dashboard', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_DATA_SOURCE', 'fixtures')
    const { ToastProvider } = await import('@/shared/components')
    const { createAppRoutes } = await import('./routes')
    const router = createMemoryRouter(createAppRoutes(), { initialEntries: ['/login'] })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const user = userEvent.setup()

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    )

    await user.type(await screen.findByRole('textbox', { name: 'Company User ID' }), 'USR-9102')
    await user.type(screen.getByLabelText('Password', { exact: true }), DEVELOPMENT_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Log In' }))

    expect(await screen.findByRole('heading', { name: 'Supervisor Dashboard' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/reviews/dashboard')
  })
})
