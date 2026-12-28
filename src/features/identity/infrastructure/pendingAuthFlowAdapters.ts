import { contractPending } from '@/shared/api'
import type { AccountActivationPort } from '../application/ports'

export { createPendingPasswordRecoveryAdapter } from './pendingPasswordRecovery'

export function createPendingAccountActivationAdapter(): AccountActivationPort {
  return {
    async validateInvitation() {
      return contractPending('identity.activation.validate')
    },
    async activate() {
      return contractPending('identity.activation.activate')
    },
  }
}
