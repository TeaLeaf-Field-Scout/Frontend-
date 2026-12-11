import type { DataSource, UserId, WebRole } from '@/shared/types'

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

export type SignInResult = { status: 'signed_in'; session: Session }
