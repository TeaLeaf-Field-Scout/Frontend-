import { AppProviders } from '../providers/AppProviders'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { AppError } from '@/shared/api'
import { createAppRoutes } from './routes'

const auth = vi.hoisted(() => ({
  signIn: vi.fn(),
  verifyMfa: vi.fn(),
  startMfaEnrollment: vi.fn(),
  confirmMfaEnrollment: vi.fn(),
}))

vi.mock('../composition/identity', async (importOriginal) => ({
  ...await importOriginal<typeof import('../composition/identity')>(),
  signIn: (await import('@/features/identity')).createSignIn(auth),
  mfaAuthentication: auth,
}))

const session = {
  user: { id: 'USR-9998', fullName: 'Administrator test fixture', role: 'ADMINISTRATOR' },
  source: 'fixtures',
  signedInAt: '2026-01-01T00:00:00.000Z',
} as const

beforeEach(() => vi.resetAllMocks())

function open(path = '/login') {
  const router = createMemoryRouter(createAppRoutes(), { initialEntries: [path] })
  render(<AppProviders><RouterProvider router={router} /></AppProviders>)
  return { router, user: userEvent.setup() }
}

async function submitPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole('textbox', { name: 'Company User ID' }), session.user.id)
  await user.type(screen.getByLabelText('Password'), 'example form input')
  await user.click(screen.getByRole('button', { name: 'Log In' }))
}

test.each([
  ['/login/verify', 'Verify Your Identity'],
  ['/login/mfa-setup', 'Set Up Two-Factor Authentication'],
])('offers a restart when %s has no pending flow', async (path, title) => {
  const { user } = open(path)
  expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  expect(screen.queryByRole('textbox', { name: 'Authentication code' })).toBeNull()
  await user.click(screen.getByRole('link', { name: 'Back to Log In' }))
  expect(await screen.findByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  expect(auth.verifyMfa).not.toHaveBeenCalled()
  expect(auth.startMfaEnrollment).not.toHaveBeenCalled()
})

test('keeps the challenge pending after a rejected code and signs in after verification', async () => {
  const challenge = { challengeId: 'test-challenge' }
  auth.signIn.mockResolvedValue({ status: 'mfa_required', challenge })
  auth.verifyMfa.mockRejectedValueOnce(new AppError('unauthorized', 'Code rejected', { code: 'MFA_CODE_REJECTED' }))
  auth.verifyMfa.mockResolvedValueOnce(session)
  const { router, user } = open()
  await submitPassword(user)
  const code = await screen.findByRole('textbox', { name: 'Authentication code' })
  await user.type(code, '123456')
  await user.click(screen.getByRole('button', { name: 'Verify' }))
  expect(await screen.findByText('The code is incorrect. Check your authenticator app and try again.')).toBeVisible()
  expect(router.state.location.pathname).toBe('/login/verify')
  expect(code).toHaveValue('')
  await user.type(code, '654321')
  await user.click(screen.getByRole('button', { name: 'Verify' }))
  expect(await screen.findByRole('heading', { name: 'Administrator Dashboard' })).toBeVisible()
  expect(auth.verifyMfa).toHaveBeenLastCalledWith(challenge, '654321')
})

test('signs a non-Administrator web user in directly without opening MFA pages', async () => {
  auth.signIn.mockResolvedValue({
    status: 'signed_in',
    session: {
      user: { ...session.user, role: 'SUPERVISOR' },
      source: 'fixtures',
      signedInAt: '2026-01-01T00:00:00.000Z',
    },
  })
  const { router, user } = open()
  await submitPassword(user)

  expect(await screen.findByRole('heading', { name: 'TeaLeaf Field Scout' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/home')
  expect(auth.verifyMfa).not.toHaveBeenCalled()
  expect(auth.startMfaEnrollment).not.toHaveBeenCalled()
})

test('asks for an enrollment grant only after verified credentials and keeps it transient', async () => {
  auth.signIn.mockRejectedValueOnce(
    new AppError('forbidden', 'Authorization required', {
      status: 403,
      code: 'MFA_ENROLLMENT_AUTHORIZATION_REQUIRED',
    }),
  )
  auth.signIn.mockResolvedValueOnce({
    status: 'mfa_enrollment_required',
    enrollment: { enrollmentId: 'test-enrollment' },
  })
  const { router, user } = open()
  await user.type(
    await screen.findByRole('textbox', { name: 'Company User ID' }),
    session.user.id,
  )
  await user.type(screen.getByLabelText('Password'), 'example form input')
  expect(
    screen.queryByLabelText('Administrator enrollment authorization'),
  ).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Log In' }))

  const grant = await screen.findByLabelText(
    'Administrator enrollment authorization',
  )
  expect(grant).toHaveAttribute('type', 'password')
  await user.type(grant, 'synthetic-one-time-grant')
  await user.click(screen.getByRole('button', { name: 'Log In' }))

  expect(auth.signIn).toHaveBeenLastCalledWith({
    userId: session.user.id,
    password: 'example form input',
    enrollmentAuthorization: 'synthetic-one-time-grant',
  })
  expect(router.state.location.pathname).toBe('/login/mfa-setup')
  expect(screen.queryByLabelText('Administrator enrollment authorization')).toBeNull()
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
})

test('requires recovery-code acknowledgement before finishing enrollment', async () => {
  const enrollment = { enrollmentId: 'test-enrollment' }
  auth.signIn.mockResolvedValue({ status: 'mfa_enrollment_required', enrollment })
  auth.startMfaEnrollment.mockResolvedValue({ qrCodeImage: null, setupKey: 'placeholder', accountLabel: null })
  auth.confirmMfaEnrollment.mockResolvedValue({ session, recoveryCodes: ['example recovery text'] })
  const { router, user } = open()
  await submitPassword(user)
  await user.type(await screen.findByRole('textbox', { name: 'Authentication code' }), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify and Continue' }))
  expect(await screen.findByRole('heading', { name: 'Save Your Recovery Codes' })).toBeVisible()
  const continueButton = screen.getByRole('button', { name: 'Continue' })
  expect(continueButton).toBeDisabled()
  expect(router.state.location.pathname).toBe('/login/mfa-setup')
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
  await user.click(screen.getByRole('checkbox', { name: 'I have saved my recovery codes' }))
  await user.click(continueButton)
  expect(await screen.findByRole('heading', { name: 'Administrator Dashboard' })).toBeVisible()
  expect(auth.confirmMfaEnrollment).toHaveBeenCalledWith(enrollment, '123456')
})
