import type { MfaEnrollmentSession, Session } from './session'

export type { MfaEnrollmentSession } from './session'

/** Approved policy: e-mail OTPs and authenticator (TOTP) codes have 6 digits. */
export const CODE_LENGTH = 6
/** Approved policy: a password recovery code is valid for 10 minutes (the backend enforces it). */
export const RECOVERY_CODE_VALIDITY_MINUTES = 10

/** What the backend provides to set up an authenticator app. Never logged or stored. */
export interface MfaEnrollmentDetails {
  /** A backend-rendered QR code image (`data:image/...`), or null if not provided. */
  qrCodeImage: string | null
  /** The setup key to type into the app manually, or null if not provided. */
  setupKey: string | null
  /** The account name the authenticator app will show, if provided. */
  accountLabel: string | null
}

export interface MfaEnrollmentResult {
  /** A session when enrollment completes a sign-in; null when the user must log in next. */
  session: Session | null
  /** One-time recovery codes, shown once if the approved design issues them. */
  recoveryCodes: string[] | null
}

/** A password recovery request. The backend returns one whether or not the account exists. */
export interface PasswordRecoveryRequest {
  recoveryId: string
  /** When the current code expires (ISO 8601), if the backend says. */
  codeExpiresAt: string | null
  /** When "Resend code" becomes available (ISO 8601), if the backend says. */
  resendAvailableAt: string | null
}

/** Short-lived authorisation to set a new password, issued after the OTP is verified. */
export interface ResetAuthorization {
  resetToken: string
  expiresAt: string | null
}

/** A valid activation invitation, as described by the backend. */
export interface ActivationInvitation {
  userId: string | null
  companyUserId?: string | null
  fullName: string | null
  /** True for Administrators: an authenticator app must be enrolled after the password. */
  requiresMfaEnrollment: boolean
}

export type ActivationResult =
  | { status: 'activated' }
  | { status: 'mfa_enrollment_required'; enrollment: MfaEnrollmentSession }

/* Error codes the screens react to. Frontend names until the Identity API confirms them. */
export const MFA_CHALLENGE_EXPIRED = 'MFA_CHALLENGE_EXPIRED'
export const TOO_MANY_ATTEMPTS = 'TOO_MANY_ATTEMPTS'
export const OTP_INVALID = 'OTP_INVALID'
export const OTP_EXPIRED = 'OTP_EXPIRED'
export const RESEND_COOLDOWN = 'RESEND_COOLDOWN'
export const RESEND_UNAVAILABLE = 'RESEND_UNAVAILABLE'
export const RECOVERY_SESSION_EXPIRED = 'RECOVERY_SESSION_EXPIRED'
export const RESET_AUTHORIZATION_EXPIRED = 'RESET_AUTHORIZATION_EXPIRED'
export const ACTIVATION_TOKEN_INVALID = 'ACTIVATION_TOKEN_INVALID'
export const ACTIVATION_TOKEN_EXPIRED = 'ACTIVATION_TOKEN_EXPIRED'
export const ACTIVATION_TOKEN_USED = 'ACTIVATION_TOKEN_USED'

export { normaliseCompanyUserId, userIdError } from './signIn'

/** Keeps digits only, up to {@link CODE_LENGTH} (pasted codes may contain spaces). */
export function normaliseCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, CODE_LENGTH)
}

export function codeError(value: string): string | null {
  const code = normaliseCode(value)
  if (!code) return 'Enter the 6-digit code'
  if (code.length !== CODE_LENGTH) return 'The code has 6 digits'
  return null
}
