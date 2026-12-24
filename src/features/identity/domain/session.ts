import type { DataSource, UserId, WebRole } from '@/shared/types'

/** A restricted session in which an Administrator must enrol an authenticator app. */
export interface MfaEnrollmentSession {
  enrollmentId: string
}

export const INVALID_CREDENTIALS = 'INVALID_CREDENTIALS'

export interface Session {
  user: {
    id: UserId
    companyUserId?: string
    fullName: string
    role: WebRole
  }

  /** Live Identity access token. Never persisted; reauthentication is required after refresh. */
  accessToken?: string
  /** ISO 8601 expiration of the live access token. */
  expiresAt?: string
  source: DataSource
  signedInAt: string
}

export type PublicUser = Session['user']

/** An opaque reference to a pending second factor issued by the authentication service. */
export interface MfaChallenge {
  challengeId: string
}

export type SignInResult = { status: 'signed_in'; session: Session }
