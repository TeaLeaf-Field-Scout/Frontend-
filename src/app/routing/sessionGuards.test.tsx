import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SessionContext } from '@/features/identity/presentation/session/sessionContext'
import { IdentityServicesContext, type IdentityServices } from '@/features/identity/presentation/services/identityServices'
import { usePersonalAlerts, usePersonalHistory, usePersonalProfile, useOwnSessions } from '@/features/identity/presentation/services/queries'
import { render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { SessionProvider, useSession } from '@/features/identity'
import { RequireRole } from './sessionGuards'

function AdministratorOnly() {
  const { session, setSession } = useSession()
  if (!session) {
    return (
      <button onClick={() => setSession({
        user: { id: 'USR-9999', fullName: 'Test Supervisor', role: 'SUPERVISOR' },
        source: 'fixtures',
        signedInAt: '2026-01-01T00:00:00.000Z',
      })}>Start supervisor session</button>
    )
  }

  return <RequireRole roles={['ADMINISTRATOR']}><p>Administrator content</p></RequireRole>
}

test('denies a signed-in supervisor access to an administrator-only route', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><SessionProvider><AdministratorOnly /></SessionProvider></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Start supervisor session' }))
  expect(screen.getByText('Access denied')).toBeVisible()
  expect(screen.getByText('You do not have permission to access this page.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/home')
  expect(screen.queryByText('Administrator content')).not.toBeInTheDocument()
})

test('personal security data stays isolated by user and sign-in instance', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  let requests = 0
  let currentUser = ''
  const live = {
    alerts: async () => ({ unreadCount: ++requests, total: 0, items: [] }),
    logins: async () => ({ total: 0, items: [] }),
    profile: async () => ({ companyUserId: 'USR-101', role: 'ADMINISTRATOR', mfaEnrolled: true }),
    context: async () => ({ userId: currentUser, sessionId: 'current' }),
    sessions: async () => [{ id: 'current', expiresAt: '2099-01-01T00:00:00Z' }],
  } as unknown as NonNullable<IdentityServices['live']>
  for (const [id, signedInAt, expected] of [
    ['USR-101', '2026-01-01T00:00:00Z', 1],
    ['USR-102', '2026-01-01T00:00:00Z', 2],
    ['USR-101', '2026-01-01T01:00:00Z', 3],
  ] as const) {
    currentUser = id
    const session = { user: { id, companyUserId: id, fullName: 'Test', role: 'ADMINISTRATOR' }, signedInAt, source: 'api' } as const
    const { result, unmount } = renderHook(() => {
      const alerts = usePersonalAlerts(live).query
      const history = usePersonalHistory()
      const profile = usePersonalProfile()
      const sessions = useOwnSessions()
      return { alerts, history, profile, sessions }
    }, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <SessionContext.Provider value={{ session, setSession: () => {} }}>
            <IdentityServicesContext.Provider value={{ live } as IdentityServices}>{children}</IdentityServicesContext.Provider>
          </SessionContext.Provider>
        </QueryClientProvider>
      ),
    })
    for (const query of Object.values(result.current)) expect(query.data).toBeUndefined()
    await waitFor(() => expect(result.current.alerts.data?.unreadCount).toBe(expected))
    await waitFor(() => expect(result.current.sessions.isSuccess).toBe(true))
    expect(result.current.history.isSuccess).toBe(true)
    expect(result.current.profile.isSuccess).toBe(id === 'USR-101')
    unmount()
  }
  client.clear()
})
