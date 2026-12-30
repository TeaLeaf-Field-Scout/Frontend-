import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { SessionProvider, useSession } from '@/features/identity'
import { ToastProvider } from '@/shared/components'
import type { WebRole } from '@/shared/types'
import { SessionShell } from './SessionShell'
import { RequireRole } from './sessionGuards'
import { ProfilePage } from '@/features/identity/presentation/pages/account/ProfilePage'

vi.mock('@/features/identity/presentation/services/identityServices', () => ({
  useIdentityServices: () => ({ live: true }),
}))

vi.mock('@/features/identity/presentation/services/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/identity/presentation/services/queries')>()
  return {
    ...actual,
    usePersonalProfile: () => ({
      data: {
        id: 'USR-SUP-01',
        companyUserId: 'EMP-402',
        fullName: 'Nimali Perera',
        email: 'nimali.perera@tealeaf.test',
        role: 'SUPERVISOR',
        scopes: [{ estateCode: 'EST-01', divisionCode: 'DIV-A', permissions: ['review.queue.read_scoped'] }],
        permissions: ['review.queue.read_scoped'],
      },
      isPending: false,
      isError: false,
    }),
  }
})

function SessionStarter({ role, fullName }: { role: WebRole; fullName: string }) {
  const { session, setSession } = useSession()
  if (!session) {
    return (
      <button
        type="button"
        onClick={() =>
          setSession({
            user: { id: 'USR-SUP-01', fullName, role },
            source: 'api',
            signedInAt: '2026-12-30T00:00:00.000Z',
          })
        }
      >
        Start session
      </button>
    )
  }
  return <SessionShell />
}

function renderProfileFlow(role: WebRole, fullName: string) {
  const router = createMemoryRouter(
    [
      {
        element: <SessionStarter role={role} fullName={fullName} />,
        children: [
          {
            path: '/reviews/dashboard',
            element: <p>Supervisor Dashboard Content</p>,
          },
          {
            path: '/home',
            element: <p>Home Content</p>,
          },
          {
            path: '/profile',
            element: (
              <RequireRole roles={['ADMINISTRATOR', 'SUPERVISOR', 'DISEASE_EXPERT', 'REPORTING_USER']}>
                <ProfilePage />
              </RequireRole>
            ),
          },
          {
            path: '/login',
            element: <p>Login Page</p>,
          },
        ],
      },
    ],
    { initialEntries: [role === 'SUPERVISOR' ? '/reviews/dashboard' : '/home'] },
  )

  return render(
    <ToastProvider>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </ToastProvider>,
  )
}

describe('Profile access and data for authenticated roles', () => {
  it('shows Profile access for Supervisor, navigates to /profile, and displays session/profile data', async () => {
    const user = userEvent.setup()
    renderProfileFlow('SUPERVISOR', 'Nimali Perera')

    await user.click(screen.getByRole('button', { name: 'Start session' }))

    const accountMenuButton = screen.getByRole('button', { name: 'Account menu for Nimali Perera, Supervisor' })
    expect(accountMenuButton).toBeVisible()

    const sidebarProfileLink = screen.getByRole('link', { name: 'My Profile' })
    expect(sidebarProfileLink).toHaveAttribute('href', '/profile')

    await user.click(sidebarProfileLink)

    expect(await screen.findByRole('heading', { name: 'My Profile' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Nimali Perera' })).toBeVisible()
    expect(screen.getAllByText('EMP-402')[0]).toBeVisible()
    expect(screen.getAllByText('Supervisor').length).toBeGreaterThan(0)
  })

  it('allows other web roles such as Disease Expert to access /profile via the account menu', async () => {
    const user = userEvent.setup()
    renderProfileFlow('DISEASE_EXPERT', 'Kamal Silva')

    await user.click(screen.getByRole('button', { name: 'Start session' }))

    const accountTrigger = screen.getByRole('button', { name: 'Account menu for Nimali Perera' })
    await user.click(accountTrigger)

    const profileMenuItems = screen.getAllByRole('link', { name: 'My Profile' })
    expect(profileMenuItems.length).toBeGreaterThanOrEqual(2)
    expect(profileMenuItems[0]).toHaveAttribute('href', '/profile')

    await user.click(profileMenuItems[0])
    expect(await screen.findByRole('heading', { name: 'My Profile' })).toBeVisible()
  })
})
