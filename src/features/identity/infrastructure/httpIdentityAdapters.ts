import { organization } from './organization'
import { z } from 'zod'
import { contractPending, type HttpClient } from '@/shared/api'
import type { AccountPort, IdentityAdminPort, ProvisionAccount } from '../application/ports'

/**
 * API-mode Identity administration and account adapters.
 *
 * Organization data uses approved v1 operations. Remaining pending ports have no matching live model.
 */
export function createHttpIdentityAdminAdapter(http: HttpClient): IdentityAdminPort {
  const pending = (operation: string) => async () => contractPending(`identity.${operation}`)
  return {
    getDashboard: pending('dashboard.get'),
    listSecurityAlerts: pending('securityAlerts.list'),
    listUsers: pending('users.list'),
    getUser: pending('users.get'),
    createUser: pending('users.create'),
    updateUser: pending('users.update'),
    updateUserScope: pending('users.scope.update'),
    ...organization(http),
    listDeviceSessions: pending('deviceSessions.list'),
    revokeDeviceSession: pending('deviceSessions.revoke'),
    getRecoveryRequest: pending('deviceSessions.recovery.get'),
    requestSessionRecovery: pending('deviceSessions.recovery.request'),
    exportData: pending('export'),
  }
}

const pendingAccountSchema = z.object({
  id: z.string().uuid(),
  companyUserId: z.string().regex(/^USR-\d{3,}$/),
  status: z.literal('pending'),
}).strict()

export function createHttpAccountProvisioningAdapter(http: HttpClient): ProvisionAccount {
  return ({ fullName, email, role }) => http.post('/api/v1/accounts', {
    fullName: fullName.trim(),
    email: email.trim().toLowerCase(),
    role,
  }, pendingAccountSchema)
}

export function createHttpAccountAdapter(http: HttpClient): AccountPort {
  const pending = (operation: string) => async () => contractPending(`identity.account.${operation}`)
  return {
    getProfile: pending('profile.get'),
    updateProfile: pending('profile.update'),
    async changePassword(_userId, { currentPassword, newPassword }) {
      await http.post('/api/v1/auth/password/change', { currentPassword, newPassword }, z.unknown())
    },
    setNotificationPreference: pending('notifications.update'),
  }
}
