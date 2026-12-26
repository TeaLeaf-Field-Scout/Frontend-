export interface SignInCredentials {
  userId: string
  password: string
  enrollmentAuthorization?: string
  recoveryCode?: string
}

// Existing AUTH-01 validation; the backend still needs to confirm the ID format.
export const COMPANY_USER_ID_PATTERN = /^USR-\d{3,}$/i

export const USER_ID_MESSAGES = {
  required: 'Enter your User ID',
  email: 'Log in with your company User ID, not an e-mail address',
  format: 'Enter a valid User ID, for example USR-003',
} as const

/** Validation message for a Company User ID, or null when it is acceptable. */
export function userIdError(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return USER_ID_MESSAGES.required
  if (trimmed.includes('@')) return USER_ID_MESSAGES.email
  if (!COMPANY_USER_ID_PATTERN.test(trimmed)) return USER_ID_MESSAGES.format
  return null
}

/** Canonical form sent to the backend: trimmed and upper-case (USR-003). */
export function normaliseCompanyUserId(value: string): string {
  return value.trim().toUpperCase()
}
