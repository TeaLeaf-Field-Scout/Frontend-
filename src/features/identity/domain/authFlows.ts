/** Approved policy: e-mail OTPs and authenticator (TOTP) codes have 6 digits. */
export const CODE_LENGTH = 6
/** Approved policy: an e-mail OTP is valid for 5 minutes (the backend enforces it). */
export const RECOVERY_CODE_VALIDITY_MINUTES = 5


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


export const TOO_MANY_ATTEMPTS = 'TOO_MANY_ATTEMPTS'
export const OTP_INVALID = 'OTP_INVALID'
export const OTP_EXPIRED = 'OTP_EXPIRED'
export const RESEND_COOLDOWN = 'RESEND_COOLDOWN'
export const RESEND_UNAVAILABLE = 'RESEND_UNAVAILABLE'
export const RECOVERY_SESSION_EXPIRED = 'RECOVERY_SESSION_EXPIRED'
export const RESET_AUTHORIZATION_EXPIRED = 'RESET_AUTHORIZATION_EXPIRED'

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
