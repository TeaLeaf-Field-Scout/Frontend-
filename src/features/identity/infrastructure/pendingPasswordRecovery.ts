import { contractPending } from '@/shared/api'
import type { PasswordRecoveryPort } from '../application/passwordRecovery'

// The recovery endpoints have no approved backend contract.
export function createPendingPasswordRecoveryAdapter(): PasswordRecoveryPort {
  return {
    async requestReset() {
      return contractPending('identity.recovery.request')
    },
    async resendCode() {
      return contractPending('identity.recovery.resend')
    },
    async verifyCode() {
      return contractPending('identity.recovery.verify')
    },
    async completeReset() {
      return contractPending('identity.recovery.complete')
    },
  }
}
