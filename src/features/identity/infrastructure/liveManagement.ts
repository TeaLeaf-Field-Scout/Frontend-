import { z } from 'zod'
import type { HttpClient } from '@/shared/api'

import { USER_ROLES } from '@/shared/types'
const uuid = z.string().uuid()
const date = z.string().datetime({ offset: true })
const permission = z.enum(['review.queue.read_scoped', 'review.details.read'])
const grant = z.object({ estateId: uuid, divisionId: uuid, permission, expiresAt: date.nullable() })
const grants = z.object({ version: z.number().int().positive(), grants: z.array(grant) })
export type ReviewItem = z.infer<typeof grant>
export type AccountStatus = 'suspended' | 'deactivated' | 'active'
const person = z.object({
  companyUserId: z.string(),
  fullName: z.string(),
  email: z.string().nullable(),
  role: z.enum(USER_ROLES),
})
const profile = person.extend({
  mfaEnrolled: z.boolean().nullish(),
  permissions: z.array(z.string()),
  scopes: z.array(z.object({ estateCode: z.string(), divisionCode: z.string(), permissions: z.array(z.string()) })),
})
const entry = person.extend({
  id: uuid,
  createdAt: date,
  status: z.enum(['active', 'inactive', 'pending', 'suspended', 'deactivated']),
})
const count = z.number().int().nonnegative()
const statistics = z.object({
  activeUsers: count,
  pendingUsers: count,
  totalUsers: count,
  estateCount: count,
  divisionCount: count,
  activeSessions: count,
  usersByRole: z.array(z.object({ role: z.enum(USER_ROLES), count })),
})
export type DirectoryEntry = z.infer<typeof entry>
export type Statistics = z.infer<typeof statistics>
export type SelfProfile = z.infer<typeof profile>
const personal = z.object({
  version: count,
  fullName: z.string(),
  preferredLanguage: z.enum(['en', 'si', 'ta']).nullable(),
  phone: z.string().nullable(),
})
const prefs = z.object({
  version: count,
  reviewEscalations: z.boolean(),
  weeklySummary: z.boolean(),
  deviceSessionAlerts: z.boolean(),
})
const pair = z.object({ estateId: uuid, divisionId: uuid })
const memberships = z.object({
  version: count,
  pairs: z.array(pair.extend({ estateCode: z.string(), divisionCode: z.string() })),
})
const display = z.object({
  timeZone: z.enum(['Asia/Colombo', 'UTC']),
  dateFormat: z.enum(['DD MMM YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY']),
  defaultLanguage: z.enum(['en', 'si', 'ta']),
})
const saved = z.object({ id: uuid, version: count, state: z.string() })
const revision = display.merge(saved).extend({ createdAt: date })
const staff = z.object({ version: count, employeeId: z.string().nullable() })
const roleInfo = z.object({ version: count, role: z.enum(USER_ROLES) })
const history = z.object({ total: count, items: z.array(z.object({ occurredAt: date, event: z.string() })) })
const audit = history.extend({
  items: z.array(
    z.object({
      occurredAt: date, event: z.string(), actor: z.string().nullable(), target: z.string().nullable(),
      source: z.enum(['management', 'identity', 'operator']).optional(),
      actorType: z.enum(['operator', 'account', 'unknown']).optional(),
      permission: z.string().nullish(), ticket: z.string().nullish(), reason: z.string().nullish(),
    }),
  ),
})
const root = '/api/v1/'
export function liveManagement(http: HttpClient) {
  const account = (id: string) => '/api/v1/accounts/' + uuid.parse(id)
  const directory = (query: string) => http.get('/api/v1/accounts?' + query, z.object({ total: count, items: z.array(entry) }))
  return {
    personal: () => http.get(root + 'auth/profile/details', personal),
    requestEmail: (email: string, password: string) =>
      http.post(root + 'auth/email-change/request', { email, password }, z.union([z.literal(''), z.undefined()])),
    confirmEmail: (currentProof: string, proposedProof: string) =>
      http.post(
        root + 'auth/email-change/confirm',
        { currentProof, proposedProof },
        z.union([z.literal(''), z.undefined()]),
      ),
    edit: (v: z.infer<typeof personal>) => http.put(root + 'auth/profile', v, personal),
    preferences: () => http.get(root + 'auth/notification-preferences', prefs),
    savePreferences: (p: z.infer<typeof prefs>) => http.put(root + 'auth/notification-preferences', p, prefs),
    logins: (page: number) =>
      http.get(root + 'auth/login-history', z.object({ total: count, items: z.array(z.object({ signedInAt: date })) }), {
        query: { page, pageSize: 10 },
      }),
    alerts: (page: number, unread: boolean) =>
      http.get(
        root + 'auth/security-alerts',
        z.object({
          total: count,
          unreadCount: count,
          items: z.array(z.object({ id: uuid, event: z.string(), occurredAt: date, read: z.boolean() })),
        }),
        { query: { page, pageSize: 10, unread: String(unread) } },
      ),
    markRead: (id: string) =>
      http.put(root + 'auth/security-alerts/' + uuid.parse(id) + '/read', {}, z.object({ id: uuid, read: z.literal(true) })),
    assigned: (id: string) =>
      http.get(
        account(id) + '/permissions',
        z.array(
          z.object({
            permission: z.string(),
            estateCode: z.string().nullable(),
            divisionCode: z.string().nullable(),
            effective: z.boolean(),
          }),
        ),
      ),
    security: (page: number) => http.get(root + 'auth/security-history', history, { query: { page, pageSize: 10 } }),
    assignments: (id: string) => http.get(account(id) + '/assignments', memberships),
    assignmentHistory: (id: string, page: number) =>
      http.get(
        account(id) + '/assignments/history',
        z.object({
          total: count,
          items: z.array(
            z.object({ estateCode: z.string(), divisionCode: z.string(), assignedAt: date, revokedAt: date.nullable() }),
          ),
        }),
        { query: { page, pageSize: 10 } },
      ),
    assign: (id: string, version: number, reason: string, pairs: z.infer<typeof pair>[]) =>
      http.put(account(id) + '/assignments', { version, reason, pairs }, memberships),
    roles: () =>
      http.get(
        root + 'roles',
        z.array(
          z.object({
            role: z.enum(USER_ROLES),
            application: z.string(),
            mfaRequired: z.boolean(),
            eligiblePermissions: z.array(z.string()),
          }),
        ),
      ),
    staff: (id: string) => http.get(account(id) + '/staff', staff),
    saveStaff: (id: string, version: number, reason: string, employeeId: string) =>
      http.put(account(id) + '/staff', { employeeId, reason, version }, staff),
    role: (id: string) => http.get(account(id) + '/role', roleInfo),
    transfer: (id: string, version: number, reason: string, role: string) =>
      http.put(account(id) + '/role', { role, reason, version }, roleInfo),
    audit: (page: number, search: string) =>
      http.get(root + 'audit-events', audit, { query: { page, pageSize: 20, search } }),
    settings: () =>
      http.get(root + 'settings', z.object({ version: count, draft: revision.nullable(), published: revision.nullable() })),
    versions: (page: number) =>
      http.get(root + 'settings/history', z.object({ total: count, items: z.array(revision) }), {
        query: { page, pageSize: 10 },
      }),
    draft: (version: number, reason: string, document: z.infer<typeof display>) =>
      http.put(root + 'settings/draft', { version, reason, document }, saved),
    publish: (version: number, reason: string, draftId: string) =>
      http.post(root + 'settings/publish', { version, reason, draftId }, saved),
    profile: () => http.get('/api/v1/auth/profile', profile),
    statistics: () => http.get('/api/v1/accounts/statistics', statistics),
    directory,
    async team(filter: { estateId: string; divisionId?: string }) {
      const members: DirectoryEntry[] = []
      const params = new URLSearchParams({ ...filter, status: 'active', pageSize: '100' })
      let total: number | undefined
      for (let page = 1; ; page++) {
        params.set('page', String(page))
        const result = await directory(params.toString())
        total ??= result.total
        members.push(...result.items)
        if (total !== result.total || members.length > total ||
            new Set(members.map(m => m.id)).size !== members.length)
          throw new Error('Assignments changed. Reload the team.')
        if (members.length === total) return members
        if (!result.items.length) throw new Error('Incomplete team list')
      }
    },
    detail: (id: string) => http.get(account(id), entry),
    status: (id: string, status: AccountStatus) => http.post(account(id) + '/status', { status }, z.unknown()),
    revoke: (id: string) => http.delete(account(id) + '/sessions', z.unknown()),
    grants: (id: string) => http.get(account(id) + '/review-grants', grants),
    replace: (id: string, version: number, items: ReviewItem[]) =>
      http.put(
        account(id) + '/review-grants',
        {
          version,
          grants: items.map(({ expiresAt, ...pair }) => (expiresAt ? { ...pair, expiresAt } : pair)),
        },
        grants,
      ),
    sessions: () => http.get('/api/v1/auth/sessions', z.array(z.object({ id: uuid, createdAt: date, expiresAt: date }))),
    context: () =>
      http.get(
        '/api/v1/auth/authorization-context',
        z.object({
          sessionId: uuid,
          userId: uuid,
          expiresAt: date,
          permissions: z.array(z.string()),
          authenticationMethods: z.array(z.string()),
        }),
      ),
    revokeSession: (id: string) => http.delete('/api/v1/auth/sessions/' + uuid.parse(id), z.unknown()),
    logoutAll: () => http.post('/api/v1/auth/logout-all', {}, z.unknown()),
  }
}
export type LiveManagement = ReturnType<typeof liveManagement>
