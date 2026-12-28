import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AppError } from '@/shared/api'
import { accountActivation } from '../composition/identity'
import { createAppRoutes } from './routes'

afterEach(() => vi.restoreAllMocks())

function open(path = '/activate?token=invitation-placeholder') {
  const router = createMemoryRouter(createAppRoutes(), { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

const invitation = { userId: '00000000-0000-4000-8000-000000000099', fullName: 'Invitation test user', requiresMfaEnrollment: false }
const passwordInput = 'example form input'

async function submitPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText(/^New Password/), passwordInput)
  await user.type(screen.getByLabelText(/^Confirm Password/), passwordInput)
  await user.click(screen.getByRole('button', { name: 'Activate Account' }))
}

test('requires an invitation link before checking or setting a password', async () => {
  const validate = vi.spyOn(accountActivation, 'validateInvitation')
  open('/activate')
  expect(await screen.findByRole('heading', { name: 'Activation link required' })).toBeVisible()
  expect(validate).not.toHaveBeenCalled()
})

test('removes the invitation token from the URL and reports an unavailable service', async () => {
  const { router } = open('/activate?token=invitation-placeholder&language=en')
  expect(await screen.findByText('Account activation service unavailable')).toBeVisible()
  expect(router.state.location.search).toBe('?language=en')
  expect(screen.queryByRole('button', { name: 'Activate Account' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
})

test.each([
  ['ACTIVATION_TOKEN_INVALID', 'Invalid activation link'],
  ['ACTIVATION_TOKEN_EXPIRED', 'Activation link expired'],
  ['ACTIVATION_TOKEN_USED', 'Activation link already used'],
])('shows the invitation problem for %s', async (code, heading) => {
  vi.spyOn(accountActivation, 'validateInvitation').mockRejectedValue(new AppError('unauthorized', 'Invitation rejected', { code }))
  open()
  expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Activate Account' })).not.toBeInTheDocument()
})

test.each([true, false])('supports an invitation without a Company User ID (Administrator %s) and hides the UUID', async (requiresMfaEnrollment) => {
  vi.spyOn(accountActivation, 'validateInvitation').mockResolvedValue({ ...invitation, requiresMfaEnrollment })
  open('/activate?token=invitation-placeholder&role=' + (requiresMfaEnrollment ? 'SUPERVISOR' : 'ADMINISTRATOR'))
  expect(await screen.findByText('Invitation test user')).toBeVisible()
  expect(document.body).not.toHaveTextContent(invitation.userId)
  expect(screen.queryByText(/User ID:/)).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Activate Account' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Back to Sign In' })).toHaveAttribute('href', '/login')
  expect(screen.queryByText(/authenticator app/)).not.toBeInTheDocument()
})

test('blocks invalid lengths and mismatched confirmation before activation', async () => {
  vi.spyOn(accountActivation, 'validateInvitation').mockResolvedValue(invitation)
  const activate = vi.spyOn(accountActivation, 'activate')
  const { user } = open()
  const password = await screen.findByLabelText(/^New Password/)
  const confirm = screen.getByLabelText(/^Confirm Password/)
  await user.type(password, 'too short')
  await user.type(confirm, 'different')
  await user.click(screen.getByRole('button', { name: 'Activate Account' }))
  expect(await screen.findByText('Use at least 12 characters')).toBeVisible()
  expect(screen.getByText('Passwords do not match')).toBeVisible()
  await user.clear(password)
  await user.paste('x'.repeat(257))
  expect(await screen.findByText('Use no more than 256 characters')).toBeVisible()
  expect(activate).not.toHaveBeenCalled()
})

test('returns the employee to Login after activation without creating a session', async () => {
  vi.spyOn(accountActivation, 'validateInvitation').mockResolvedValue(invitation)
  const activate = vi.spyOn(accountActivation, 'activate').mockResolvedValue({ status: 'activated' })
  const { router, user } = open()
  await submitPassword(user)
  expect(await screen.findByText('Your account is active. Log in with your User ID and new password.')).toBeVisible()
  expect(router.state.location.pathname).toBe('/login')
  expect(activate).toHaveBeenCalledWith('invitation-placeholder', passwordInput, passwordInput)
})

test('hands off an Administrator activation to authenticator enrollment', async () => {
  vi.spyOn(accountActivation, 'validateInvitation').mockResolvedValue({ ...invitation, requiresMfaEnrollment: true })
  vi.spyOn(accountActivation, 'activate').mockResolvedValue({
    status: 'mfa_enrollment_required',
    enrollment: { enrollmentId: 'enrollment-placeholder' },
  })
  const { router, user } = open()
  await submitPassword(user)
  expect(await screen.findByRole('heading', { name: 'Set Up Two-Factor Authentication' })).toBeVisible()
  expect(await screen.findByText('Two-factor setup service unavailable')).toBeVisible()
  expect(router.state.location.pathname).toBe('/login/mfa-setup')
  expect(router.state.location.search).toBe('')
})
