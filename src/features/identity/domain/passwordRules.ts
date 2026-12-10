export const MIN_PASSWORD_LENGTH = 12

export function newPasswordErrors(newPassword: string, confirmPassword: string): Partial<Record<'newPassword' | 'confirmPassword', string>> {
  const errors: Partial<Record<'newPassword' | 'confirmPassword', string>> = {}
  if (!newPassword) errors.newPassword = 'Enter a new password'
  else if (newPassword.length < MIN_PASSWORD_LENGTH) errors.newPassword = `Use at least ${MIN_PASSWORD_LENGTH} characters`
  if (!confirmPassword) errors.confirmPassword = 'Confirm your new password'
  else if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords do not match'
  return errors
}
