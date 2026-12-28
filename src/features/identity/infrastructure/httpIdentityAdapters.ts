import { z } from 'zod'
import { contractPending, type HttpClient } from '@/shared/api'
import type { AccountPort, IdentityAdminPort, ProvisionAccount } from '../application/ports'

/**
 * API-mode Identity administration and account adapters.
 *
 * These frontend operations stay pending until they are wired to verified service contracts.
 */
export function createHttpIdentityAdminAdapter(http: HttpClient): IdentityAdminPort {
  void http // Kept so the wiring is in place once the contract is approved.
  const pending = (operation: string) => async () => contractPending(`identity.${operation}`)
  return {
    getDashboard: pending('dashboard.get'),
    listSecurityAlerts: pending('securityAlerts.list'),
    listUsers: pending('users.list'),
    getUser: pending('users.get'),
    createUser: pending('users.create'),
    updateUser: pending('users.update'),
    updateUserScope: pending('users.scope.update'),
    listEstates: pending('estates.list'),
    getEstate: pending('estates.get'),
    createEstate: pending('estates.create'),
    updateEstate: pending('estates.update'),
    listDivisions: pending('divisions.list'),
    getDivision: pending('divisions.get'),
    createDivision: pending('divisions.create'),
    updateDivision: pending('divisions.update'),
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
