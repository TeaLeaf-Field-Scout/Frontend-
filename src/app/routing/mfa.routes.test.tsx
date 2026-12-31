import { AppProviders } from '../providers/AppProviders'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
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
afterEach(() => vi.unstubAllEnvs())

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
  expect(await screen.findByRole('heading', { name: 'Administrator Dashboard' }, { timeout: 6000 })).toBeVisible()
  expect(auth.verifyMfa).toHaveBeenLastCalledWith(challenge, '654321')
})

test.each(['SUPERVISOR', 'DISEASE_EXPERT', 'REPORTING_USER'] as const)('signs %s in directly without opening MFA pages', async (role) => {
  vi.stubEnv('VITE_DATA_SOURCE', 'fixtures')
  auth.signIn.mockResolvedValue({
    status: 'signed_in',
    session: {
      user: { ...session.user, role },
      source: 'fixtures',
      signedInAt: '2026-01-01T00:00:00.000Z',
    },
  })
  const { router, user } = open()
  await submitPassword(user)

  expect(await screen.findByRole('link', { name: 'TeaLeaf Field Scout home' })).toBeVisible()
  if (role === 'SUPERVISOR') expect(await screen.findByRole('heading', { name: 'Supervisor Dashboard' }, { timeout: 6000 })).toBeVisible()
  expect(router.state.location.pathname).toBe(role === 'SUPERVISOR' ? '/reviews/dashboard' : '/home')
  expect(auth.verifyMfa).not.toHaveBeenCalled()
  expect(auth.startMfaEnrollment).not.toHaveBeenCalled()
})

test('asks for an enrollment grant only after verified credentials and keeps it transient', async () => {
  auth.startMfaEnrollment.mockResolvedValue({
    qrCodeImage: null,
    setupKey: 'synthetic-setup',
    accountLabel: null,
  })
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
  const authorization = 'aB9_-0'.repeat(7) + 'w'
  await user.click(grant)
  await user.paste(' ' + authorization + ' ')
  expect(grant).toHaveValue(' ' + authorization + ' ')
  await user.click(screen.getByRole('button', { name: 'Log In' }))

  expect(auth.signIn).toHaveBeenLastCalledWith({
    userId: session.user.id,
    password: 'example form input',
    enrollmentAuthorization: authorization,
  })
  expect(router.state.location.pathname).toBe('/login/mfa-setup')
  expect(await screen.findByText('synthetic-setup')).toBeVisible()
  expect(screen.queryByLabelText('Administrator enrollment authorization')).toBeNull()
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
})

test('rejects malformed grants locally and explains possible expiry after rejection', async () => {
  auth.signIn.mockRejectedValue(new AppError('forbidden', 'Required', {
    status: 403, code: 'MFA_ENROLLMENT_AUTHORIZATION_REQUIRED',
  }))
  const { user } = open()
  await submitPassword(user)
  const field = await screen.findByLabelText('Administrator enrollment authorization')
  const submit = screen.getByRole('button', { name: 'Log In' })
  for (const invalid of ['x'.repeat(42), 'x'.repeat(44), 'x'.repeat(42) + '!']) {
    await user.clear(field)
    await user.click(field)
    await user.paste(invalid)
    await user.click(submit)
    expect(screen.getByText('Check your enrollment authorization')).toBeVisible()
    expect(field).toHaveValue(invalid)
    expect(auth.signIn).toHaveBeenCalledTimes(1)
  }
  await user.clear(field)
  await user.click(field)
  await user.paste('x'.repeat(42) + 'A')
  await user.click(submit)
  expect(await screen.findByText(/may have expired/)).toBeVisible()
  expect(field).toHaveValue('')
  await user.click(screen.getByRole('button', { name: 'Cancel Administrator setup' }))
  expect(field).not.toBeInTheDocument()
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
  expect(await screen.findByRole('heading', { name: 'Administrator Dashboard' }, { timeout: 6000 })).toBeVisible()
  expect(auth.confirmMfaEnrollment).toHaveBeenCalledWith(enrollment, '123456')
})
