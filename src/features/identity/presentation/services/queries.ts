import { useCurrentSession } from '../session/sessionContext'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DivisionId, EstateId, UserId } from '@/shared/types'
import type { DivisionInput, EstateInput, ScopeChangeInput, UserInput, VersionedInput } from '../../application/ports'
import type { ExportKind, NotificationPreferenceKey, Profile } from '../../domain/models'
import type { ConfigurationDocument } from '../../domain/configuration'
import { useIdentityServices, type IdentityServices } from './identityServices'

/** Every Identity query key starts with this, so a write can refresh all Identity screens. */
export const IDENTITY_KEY = ['identity'] as const

export const identityKeys = {
  dashboard: () => [...IDENTITY_KEY, 'dashboard'] as const,
  securityAlerts: () => [...IDENTITY_KEY, 'security-alerts'] as const,
  users: () => [...IDENTITY_KEY, 'users'] as const,
  user: (id: UserId) => [...IDENTITY_KEY, 'user', id] as const,
  estates: () => [...IDENTITY_KEY, 'estates'] as const,
  estate: (id: EstateId) => [...IDENTITY_KEY, 'estate', id] as const,
  divisions: () => [...IDENTITY_KEY, 'divisions'] as const,
  division: (id: DivisionId) => [...IDENTITY_KEY, 'division', id] as const,
  sessions: () => [...IDENTITY_KEY, 'device-sessions'] as const,
  recovery: (sessionId: string) => [...IDENTITY_KEY, 'recovery', sessionId] as const,
  profile: (id: UserId) => [...IDENTITY_KEY, 'profile', id] as const,
  auditLog: () => [...IDENTITY_KEY, 'audit-log'] as const,
  configuration: () => [...IDENTITY_KEY, 'configuration'] as const,
}

export function usePersonalProfile() {
  const { live } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({ queryKey: ['identity', 'self', user.id, signedInAt], enabled: !!live, retry: false, queryFn: async () => {
    const profile = await live!.profile()
    if (profile.companyUserId !== user.companyUserId || profile.role !== user.role) throw new Error('Session changed')
    return profile
  } })
}

// Shared by the directory, account views and their authorized child panels.
export function useViewer() {
  const { user, signedInAt } = useCurrentSession()
  const key = ['identity', 'viewer', user.id, signedInAt] as const
  const profile = usePersonalProfile()
  const can = (permission: string) => profile.isSuccess && profile.data.permissions.includes(permission)
  const editRestriction = (target: { id: string; status: string; role: string }) => {
    if (target.id.toLowerCase() === user.id.toLowerCase()) return 'Use My Profile to manage your own account.'
    if (target.status !== 'active') return target.status === 'pending'
      ? 'Editing is available after account activation.' : 'Only active accounts can be edited.'
    if (profile.isPending) return 'Checking editing access...'
    if (profile.isError) return 'Editing access could not be verified.'
    if (!can('identity.users.manage')) return 'Account management access is required.'
    if (can('identity.staff.manage')) return null
    if (target.role === 'ADMINISTRATOR') return 'Administrator roles are protected. Staff editing access is required.'
    return can('identity.roles.manage') ? null : 'You need staff or role management access to edit this account.'
  }
  return { key, profile, can, editRestriction }
}

export function usePersonalAlerts(live: IdentityServices['live'], page = 1, unread = false) {
  const { user, signedInAt } = useCurrentSession()
  const key = ['identity', 'inbox', user.id, signedInAt] as const
  const query = useQuery({
    queryKey: [...key, page, unread],
    queryFn: () => live!.alerts(page, unread),
    enabled: !!live,
    retry: false,
  })
  return { key, query }
}

export function usePersonalHistory(page = 1, security = false, enabled = true) {
  const { live } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({
    queryKey: ['identity', 'personal-history', user.id, signedInAt, page, security],
    queryFn: async () => security ? live!.security(page) : live!.logins(page),
    enabled: !!live && enabled,
    retry: false,
  })
}

export function useOwnSessions() {
  const { live } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({
    queryKey: ['identity', 'own-sessions', user.id, signedInAt],
    enabled: !!live,
    retry: false,
    queryFn: async () => {
      const [context, sessions] = await Promise.all([live!.context(), live!.sessions()])
      const current = sessions.find(session => session.id === context.sessionId)
      if (context.userId !== user.id || !current || Date.parse(current.expiresAt) <= Date.now()) {
        throw new Error('Session changed')
      }
      return { current, sessions }
    },
    staleTime: query => {
      const rows = query.state.data?.sessions
      if (!rows) return 0
      const expiry = Math.min(...rows.map(row => Date.parse(row.expiresAt)))
      return Math.max(0, Math.min(30_000, expiry - query.state.dataUpdatedAt))
    },
    refetchInterval: query => {
      const rows = query.state.data?.sessions
      if (!rows || query.state.status === 'error') return false
      return Math.max(1000, Math.min(2147483647, Math.min(...rows.map(row => Date.parse(row.expiresAt))) - Date.now()))
    },
  })
}

export function useAdminDashboard(enabled = true) {
  const { admin } = useIdentityServices()
  return useQuery({ enabled, queryKey: identityKeys.dashboard(), queryFn: ({ signal }) => admin.getDashboard(signal) })
}

/** Security events reported by the source; `contract_pending` in API mode, not retried. */
export function useSecurityAlerts(enabled = true) {
  const { admin } = useIdentityServices()
  return useQuery({ enabled, queryKey: identityKeys.securityAlerts(), queryFn: ({ signal }) => admin.listSecurityAlerts(signal), retry: false })
}

export function useUsers(enabled = true) {
  const { admin } = useIdentityServices()
  return useQuery({ enabled, queryKey: identityKeys.users(), queryFn: ({ signal }) => admin.listUsers(signal) })
}

export function useUserDetail(userId: UserId) {
  const { admin, live } = useIdentityServices()
  return useQuery({ enabled: !live, queryKey: identityKeys.user(userId), queryFn: ({ signal }) => admin.getUser(userId, signal) })
}

export function useEstates(enabled = true) {
  const { admin } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({ enabled, queryKey: [...identityKeys.estates(), user.id, signedInAt], queryFn: ({ signal }) => admin.listEstates(signal) })
}

export function useEstateDetail(estateId: EstateId, enabled = true) {
  const { admin } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({ enabled, queryKey: [...identityKeys.estate(estateId), user.id, signedInAt], queryFn: ({ signal }) => admin.getEstate(estateId, signal) })
}

export function useDivisions(enabled = true) {
  const { admin, live } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  const client = useQueryClient()
  return useQuery({
    enabled, queryKey: [...identityKeys.divisions(), user.id, signedInAt],
    queryFn: async ({ signal }) => {
      if (!live) return admin.listDivisions(signal)
      const parents = await client.fetchQuery({
        queryKey: [...identityKeys.estates(), user.id, signedInAt],
        queryFn: ({ signal }) => admin.listEstates(signal),
        staleTime: 0,
      })
      signal.throwIfAborted()
      return admin.listDivisions(signal, parents)
    },
  })
}

export function useDivisionDetail(divisionId: DivisionId, enabled = true) {
  const { admin } = useIdentityServices()
  const { user, signedInAt } = useCurrentSession()
  return useQuery({ enabled, queryKey: [...identityKeys.division(divisionId), user.id, signedInAt], queryFn: ({ signal }) => admin.getDivision(divisionId, signal) })
}

export function useDeviceSessions(enabled = true) {
  const { admin } = useIdentityServices()
  return useQuery({ enabled, queryKey: identityKeys.sessions(), queryFn: ({ signal }) => admin.listDeviceSessions(signal) })
}

export function useRecoveryRequest(sessionId: string) {
  const { admin } = useIdentityServices()
  return useQuery({ queryKey: identityKeys.recovery(sessionId), queryFn: ({ signal }) => admin.getRecoveryRequest(sessionId, signal) })
}

export function useProfile(userId: UserId) {
  const { account, live } = useIdentityServices()
  return useQuery({ enabled: !live, queryKey: identityKeys.profile(userId), queryFn: ({ signal }) => account.getProfile(userId, signal) })
}

/** A mutation that refreshes every Identity query once it succeeds. */
function useIdentityMutation<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: IDENTITY_KEY }),
  })
}

export function useCreateUser() {
  const { admin } = useIdentityServices()
  return useIdentityMutation((input: UserInput) => admin.createUser(input))
}

export function useUpdateUser(userId: UserId) {
  const { admin } = useIdentityServices()
  return useIdentityMutation((input: UserInput & VersionedInput) => admin.updateUser(userId, input))
}

export function useUpdateUserScope(userId: UserId) {
  const { admin } = useIdentityServices()
  return useIdentityMutation((input: ScopeChangeInput) => admin.updateUserScope(userId, input))
}

export function useCreateEstate() {
  const { admin } = useIdentityServices()
  return useIdentityMutation((input: EstateInput) => admin.createEstate(input))
}

export function useUpdateEstate() {
  const { admin } = useIdentityServices()
  return useIdentityMutation(({ id, input }: { id: EstateId; input: EstateInput }) => admin.updateEstate(id, input))
}

export function useCreateDivision() {
  const { admin } = useIdentityServices()
  return useIdentityMutation((input: DivisionInput) => admin.createDivision(input))
}

export function useUpdateDivision() {
  const { admin } = useIdentityServices()
  return useIdentityMutation(({ id, input }: { id: DivisionId; input: Omit<DivisionInput, 'estateId'> }) => admin.updateDivision(id, input))
}

export function useRevokeDeviceSession() {
  const { admin } = useIdentityServices()
  return useIdentityMutation((sessionId: string) => admin.revokeDeviceSession(sessionId))
}

export function useRequestSessionRecovery() {
  const { admin } = useIdentityServices()
  return useIdentityMutation((sessionId: string) => admin.requestSessionRecovery(sessionId))
}

export function useExport() {
  const { admin } = useIdentityServices()
  return useMutation({ mutationFn: (kind: ExportKind) => admin.exportData(kind) })
}

export function useUpdateProfile(userId: UserId) {
  const { account } = useIdentityServices()
  return useIdentityMutation((input: { fullName: string; language: Profile['language'] }) => account.updateProfile(userId, input))
}

export function useChangePassword(userId: UserId) {
  const { account } = useIdentityServices()
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) => account.changePassword(userId, input),
  })
}

export function useSetNotificationPreference(userId: UserId) {
  const { account } = useIdentityServices()
  return useIdentityMutation(({ key, enabled }: { key: NotificationPreferenceKey; enabled: boolean }) =>
    account.setNotificationPreference(userId, key, enabled),
  )
}

/** The administrative audit log (contract pending in API mode, not retried). */
export function useAuditLog() {
  const { auditLog } = useIdentityServices()
  return useQuery({ queryKey: identityKeys.auditLog(), queryFn: ({ signal }) => auditLog.listAuditLog(signal), retry: false })
}

/** The system configuration: current version, history and open draft (contract pending in API mode). */
export function useConfiguration(enabled = true) {
  const { configuration } = useIdentityServices()
  return useQuery({ enabled, queryKey: identityKeys.configuration(), queryFn: ({ signal }) => configuration.getConfiguration(signal), retry: false })
}

export function useSaveConfigurationDraft() {
  const { configuration } = useIdentityServices()
  return useIdentityMutation(({ document, baseVersion }: { document: ConfigurationDocument; baseVersion: number }) => configuration.saveDraft(document, baseVersion))
}

export function useDiscardConfigurationDraft() {
  const { configuration } = useIdentityServices()
  return useIdentityMutation((baseVersion: number) => configuration.discardDraft(baseVersion))
}

export function usePublishConfiguration() {
  const { configuration } = useIdentityServices()
  return useIdentityMutation(({ baseVersion, reason }: { baseVersion: number; reason: string }) => configuration.publishDraft(baseVersion, reason))
}

export function useRollbackConfiguration() {
  const { configuration } = useIdentityServices()
  return useIdentityMutation(({ targetVersion, baseVersion, reason }: { targetVersion: number; baseVersion: number; reason: string }) =>
    configuration.rollback(targetVersion, baseVersion, reason),
  )
}
