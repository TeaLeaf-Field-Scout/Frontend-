import type { DataSource, UserId, WebRole } from '@/shared/types'

/** A restricted session in which an Administrator must enrol an authenticator app. */
export interface MfaEnrollmentSession {
  enrollmentId: string
}

export const INVALID_CREDENTIALS = 'INVALID_CREDENTIALS'

export interface Session {
  user: {
    id: UserId
    fullName: string
    role: WebRole
  }
  source: DataSource
  signedInAt: string
}

/** An opaque reference to a pending second factor issued by the authentication service. */
export interface MfaChallenge {
  challengeId: string
}

export type SignInResult = { status: 'signed_in'; session: Session }
