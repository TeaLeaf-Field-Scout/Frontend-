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
const person = z.object({ companyUserId: z.string(), fullName: z.string(), email: z.string().nullable(), role: z.enum(USER_ROLES) })
const profile = person.extend({
  permissions: z.array(z.string()),
  scopes: z.array(z.object({ estateCode: z.string(), divisionCode: z.string(), permissions: z.array(z.string()) })),
})
const entry = person.extend({ id: uuid, createdAt: date, status: z.enum(['active','inactive','pending','suspended','deactivated']) })
const count = z.number().int().nonnegative()
const statistics = z.object({
  activeUsers: count, pendingUsers: count, totalUsers: count, estateCount: count, divisionCount: count, activeSessions: count,
  usersByRole: z.array(z.object({ role: z.enum(USER_ROLES), count })),
})
export type DirectoryEntry = z.infer<typeof entry>
export type Statistics = z.infer<typeof statistics>
export type SelfProfile = z.infer<typeof profile>
export function liveManagement(http: HttpClient) {
  const account = (id: string) => '/api/v1/accounts/' + uuid.parse(id)
  return {
    profile: () => http.get('/api/v1/auth/profile', profile),
    statistics: () => http.get('/api/v1/accounts/statistics', statistics),
    directory: (query: string) => http.get('/api/v1/accounts?' + query, z.object({ total: count, items: z.array(entry) })),
    detail: (id: string) => http.get(account(id), entry),
    status: (id: string, status: AccountStatus) => http.post(account(id) + '/status', { status }, z.unknown()),
    revoke: (id: string) => http.delete(account(id) + '/sessions', z.unknown()),
    grants: (id: string) => http.get(account(id) + '/review-grants', grants),
    replace: (id: string, version: number, items: ReviewItem[]) => http.put(account(id) + '/review-grants', {
      version, grants: items.map(({ expiresAt, ...pair }) => expiresAt ? { ...pair, expiresAt } : pair),
    }, grants),
    sessions: () => http.get('/api/v1/auth/sessions', z.array(z.object({ id: uuid, createdAt: date, expiresAt: date }))),
    context: () => http.get('/api/v1/auth/authorization-context', z.object({
      sessionId: uuid, userId: uuid, expiresAt: date, permissions: z.array(z.string()), authenticationMethods: z.array(z.string()),
    })),
    revokeSession: (id: string) => http.delete('/api/v1/auth/sessions/' + uuid.parse(id), z.unknown()),
    logoutAll: () => http.post('/api/v1/auth/logout-all', {}, z.unknown()),
  }
}
export type LiveManagement = ReturnType<typeof liveManagement>
