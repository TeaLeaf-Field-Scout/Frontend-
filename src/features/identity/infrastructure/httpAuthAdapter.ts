import { contractPending } from '@/shared/api'
import type { SignIn } from '../application/authUseCases'
import type { AuthPort } from '../application/ports'

export const pendingSignIn: SignIn = async () => contractPending('identity.auth.signIn')

export const pendingMfa: Pick<AuthPort, 'verifyMfa' | 'startMfaEnrollment' | 'confirmMfaEnrollment'> = {
  async verifyMfa() { return contractPending('identity.auth.verifyMfa') },
  async startMfaEnrollment() { return contractPending('identity.auth.mfaEnrollment.start') },
  async confirmMfaEnrollment() { return contractPending('identity.auth.mfaEnrollment.confirm') },
}
