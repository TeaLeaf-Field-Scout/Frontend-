import { render, screen } from '@testing-library/react'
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
