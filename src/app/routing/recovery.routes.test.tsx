import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { passwordRecovery } from '../composition/identity'
import { createAppRoutes } from './routes'

function renderRoute(path = '/forgot-password') {
  const router = createMemoryRouter(createAppRoutes(), { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

afterEach(() => vi.restoreAllMocks())

test('validates User ID and reports the pending recovery service', async () => {
  const user = renderRoute('/login')
  await user.click(await screen.findByRole('link', { name: 'Forgot password?' }))
  const submit = await screen.findByRole('button', { name: 'Continue' })
  await user.click(submit)
  expect(await screen.findByText('Enter your User ID', { selector: 'p' })).toBeVisible()
  await user.type(screen.getByRole('textbox', { name: 'User ID' }), 'USR-003')
  await user.click(submit)
  expect(await screen.findByText('Password reset service unavailable')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Back to Log In' }))
  expect(await screen.findByRole('heading', { name: 'Welcome Back' })).toBeVisible()
})

test('carries the recovery request and reset authorization across routes', async () => {
  const request = { recoveryId: 'recovery-reference', codeExpiresAt: null, resendAvailableAt: null }
  const authorization = { resetToken: 'reset-reference', expiresAt: null }
  vi.spyOn(passwordRecovery, 'requestReset').mockResolvedValue(request)
  const verify = vi.spyOn(passwordRecovery, 'verifyCode').mockResolvedValue(authorization)
  const complete = vi.spyOn(passwordRecovery, 'completeReset').mockResolvedValue()

  const user = renderRoute()
  await user.type(await screen.findByRole('textbox', { name: 'User ID' }), 'USR-003')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify Code' }))
  expect(verify).toHaveBeenCalledWith(request, '123456')
  const password = 'example-password'
  await user.type(await screen.findByLabelText(/^New Password\s*\*$/), password)
  await user.type(screen.getByLabelText(/^Confirm New Password\s*\*$/), password)
  await user.click(screen.getByRole('button', { name: 'Update Password' }))
  expect(await screen.findByRole('heading', { name: 'Password Updated Successfully' })).toBeVisible()
  expect(complete).toHaveBeenCalledWith(authorization, password, password)
  await user.click(screen.getByRole('link', { name: 'Back to Log In' }))
  expect(await screen.findByText('Your password was updated. Log in with your new password.')).toBeVisible()
})

test('offers a restart when the verification route opens without a recovery request', async () => {
  const user = renderRoute('/forgot-password/verify')
  await user.click(await screen.findByRole('link', { name: 'Request a new code' }))
  expect(await screen.findByRole('heading', { name: 'Forgot Password?' })).toBeVisible()
})
