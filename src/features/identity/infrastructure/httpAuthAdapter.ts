import { z } from 'zod'
import { AppError, contractPending, createHttpClient, type HttpClient } from '@/shared/api'
import { apiOrigin, identityPaths } from '@/shared/config/api'
import { isWebRole, USER_ROLES } from '@/shared/types'
import type { AccountActivationPort, AuthPort, PasswordRecoveryPort } from '../application/ports'
import type { MfaEnrollmentDetails, MfaEnrollmentResult, ActivationInvitation, ActivationResult, PasswordRecoveryRequest, ResetAuthorization } from '../domain/authFlows'
import type { Session, SignInResult } from '../domain/session'

let accessToken: string | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function clearAccessToken(): void {
  accessToken = null
}

export async function validateLiveCurrentUser(signal?: AbortSignal): Promise<Session['user'] | null> {
  if (!accessToken) return null
  const http = createHttpClient({
    baseUrl: () => apiOrigin('identity'),
    timeoutMs: 15000,
    getAccessToken,
  })
  try {
    const user = await http.get('/api/v1/auth/me', publicUserSchema, { signal })
    if (!isWebRole(user.role)) {
      clearAccessToken()
      return null
    }
    return {
      id: user.id,
      companyUserId: user.companyUserId,
      fullName: user.fullName,
      role: user.role,
    }
  } catch (error) {
    if (error instanceof AppError && (error.status === 401 || error.status === 403)) {
      clearAccessToken()
      return null
    }
    throw error
  }
}

const managementContext = z.object({
  userId: z.string().uuid(),
  role: z.enum(USER_ROLES),
  authenticationMethods: z.array(z.string()),
  permissions: z.array(z.string()),
  expiresAt: z.string().datetime({ offset: true }),
})

export async function readWorkspaceAccess(signal?: AbortSignal) {
  const http = createHttpClient({ baseUrl: () => apiOrigin('identity'), timeoutMs: 15000, getAccessToken })
  return http.get('/api/v1/auth/authorization-context', managementContext.extend({
    grants: z.array(z.object({
      permission: z.string(), estateId: z.string().uuid(), divisionId: z.string().uuid(),
      expiresAt: z.string().datetime({ offset: true }).nullable(),
    })),
  }), { signal })
}

export async function canManageIdentity(userId: string, signal?: AbortSignal, client?: HttpClient) {
  const http = client ?? createHttpClient({ baseUrl: () => apiOrigin('identity'), timeoutMs: 15000, getAccessToken })
  const context = await http.get('/api/v1/auth/authorization-context', managementContext, { signal })
  return context.userId === userId && context.role === 'ADMINISTRATOR'
    && context.authenticationMethods.includes('otp')
    && context.permissions.includes('identity.users.manage')
    && Date.parse(context.expiresAt) > Date.now()
}

const publicUserSchema = z.object({
  id: z.string(),
  companyUserId: z.string(),
  fullName: z.string(),
  role: z.enum(USER_ROLES),
}).strict()

const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
  user: publicUserSchema,
}).strict()

const mfaChallengeSchema = z.object({
  status: z.literal('mfa_required'),
  challenge: z.object({ challengeId: z.string().min(1) }).strict(),
}).strict()

const mfaEnrollmentSchema = z.object({
  status: z.literal('mfa_enrollment_required'),
  enrollment: z.object({ enrollmentId: z.string().min(1) }).strict(),
}).strict()

const loginOutcomeSchema = z.union([loginResponseSchema, mfaChallengeSchema, mfaEnrollmentSchema])

const enrollmentSetupSchema = z.object({
  qrCodeImage: z.string().nullable(),
  setupKey: z.string().nullable(),
  accountLabel: z.string().nullable(),
}).strict()

const enrollmentConfirmSchema = z.object({
  session: loginResponseSchema,
  recoveryCodes: z.array(z.string()),
}).strict()

function liveSession(
  response: z.infer<typeof loginResponseSchema>,
  requiredRole: 'web-user' | 'administrator',
): Session {
  if (!isWebRole(response.user.role)) {
    throw new AppError('forbidden', 'Field workers must use the mobile application.')
  }
  if (
    (requiredRole === 'administrator') !==
    (response.user.role === 'ADMINISTRATOR')
  ) {
    throw new AppError('contract_mismatch', 'The server returned an inconsistent authentication result.')
  }
  accessToken = response.accessToken
  return {
    user: {
      id: response.user.id,
      companyUserId: response.user.companyUserId,
      fullName: response.user.fullName,
      role: response.user.role,
    },
    accessToken: response.accessToken,
    expiresAt: new Date(Date.now() + response.expiresIn * 1000).toISOString(),
    source: 'api',
    signedInAt: new Date().toISOString(),
  }
}

function endpointError(error: unknown, code: string): never {
  if (error instanceof AppError) {
    if (error.status === 401) throw new AppError(error.kind, 'Invalid credentials.', {
      status: error.status,
      code,
      correlationId: error.correlationId,
      details: error.details,
      cause: error,
    })
    throw error
  }
  throw error
}

export function createLiveHttpAuthAdapter(client?: HttpClient): AuthPort {
  const http: HttpClient = client ?? createHttpClient({
    baseUrl: () => apiOrigin('identity'),
    timeoutMs: 15000,
    getAccessToken,
  })

  return {
    async signIn(credentials, signal) {
      clearAccessToken()
      try {
        if (credentials.recoveryCode) {
          return await http.post('/api/v1/auth/mfa/recover', {
            companyUserId: credentials.userId,
            password: credentials.password,
            recoveryCode: credentials.recoveryCode,
          }, mfaEnrollmentSchema, { signal })
        }
        const response = await http.post(identityPaths.login, {
          companyUserId: credentials.userId,
          password: credentials.password,
          application: 'web',
          ...(credentials.enrollmentAuthorization
            ? { enrollmentAuthorization: credentials.enrollmentAuthorization }
            : {}),
        }, loginOutcomeSchema, { signal })
        if ('status' in response && response.status === 'mfa_required') return response
        if ('status' in response && response.status === 'mfa_enrollment_required') return response
        return { status: 'signed_in', session: liveSession(response, 'web-user') } satisfies SignInResult
      } catch (error) {
        clearAccessToken()
        return endpointError(error, 'INVALID_CREDENTIALS')
      }
    },
    async verifyMfa(challenge, code, signal) {
      const response = await http.post('/api/v1/auth/mfa/verify', {
        challengeId: challenge.challengeId,
        code,
      }, loginResponseSchema, { signal })
      return liveSession(response, 'administrator')
    },
    async startMfaEnrollment(enrollment, signal) {
      const response = await http.post('/api/v1/auth/mfa/enrollment/start', {
        enrollmentId: enrollment.enrollmentId,
      }, enrollmentSetupSchema, { signal })
      return response satisfies MfaEnrollmentDetails
    },
    async confirmMfaEnrollment(enrollment, code, signal) {
      const response = await http.post('/api/v1/auth/mfa/enrollment/confirm', {
        enrollmentId: enrollment.enrollmentId,
        code,
      }, enrollmentConfirmSchema, { signal })
      const session = liveSession(response.session, 'administrator')
      return {
        session,
        recoveryCodes: response.recoveryCodes,
      } satisfies MfaEnrollmentResult
    },
    async signOut() {
      try {
        await http.post('/api/v1/auth/logout', {}, z.unknown())
      } finally {
        clearAccessToken()
      }
    },
  }
}

export function createLivePasswordRecoveryAdapter(): PasswordRecoveryPort {
  const http = createHttpClient({ baseUrl: () => apiOrigin('identity'), timeoutMs: 15000, getAccessToken })
  return {
    async remindUserId(email){await http.post('/api/v1/auth/user-id/forgot',{email},z.union([z.literal(''),z.undefined()]))},
    async requestReset(userId, signal) {
      const response = await http.post('/api/v1/auth/password/forgot', { companyUserId: userId }, z.object({
        recoveryId: z.string(),
        codeExpiresAt: z.string().nullable(),
        resendAvailableAt: z.string().nullable(),
      }), { signal })
      return response satisfies PasswordRecoveryRequest
    },
    async resendCode() {
      throw new AppError('contract_pending', 'Password recovery resend is not supported by the backend.')
    },
    async verifyCode(recovery, code, signal) {
      const response = await http.post('/api/v1/auth/password/recovery/verify', {
        recoveryId: recovery.recoveryId,
        code,
      }, z.object({ resetToken: z.string(), expiresAt: z.string().nullable() }), { signal })
      return response satisfies ResetAuthorization
    },
    async completeReset(authorization, newPassword, signal) {
      await http.post('/api/v1/auth/password/reset', {
        resetToken: authorization.resetToken,
        newPassword,
      }, z.unknown(), { signal })
      clearAccessToken()
    },
  }
}

export function createLiveAccountActivationAdapter(): AccountActivationPort {
  const http = createHttpClient({ baseUrl: () => apiOrigin('identity'), timeoutMs: 15000, getAccessToken })
  return {
    async validateInvitation(token, signal) {
      const response = await http.post('/api/v1/auth/activation/verify', { activationToken: token }, z.object({
        userId: z.string().nullable(),
        companyUserId: z.string().trim().nullish(),
        fullName: z.string().nullable(),
        requiresMfaEnrollment: z.boolean(),
      }), { signal })
      return response satisfies ActivationInvitation
    },
    async activate(token, password, signal): Promise<ActivationResult> {
      const response = await http.post('/api/v1/auth/activation/complete', {
        activationToken: token,
        newPassword: password,
      }, z.object({ status: z.literal('activated') }), { signal })
      return response
    },
  }
}

export const pendingSignIn: AuthPort['signIn'] = async () => contractPending('identity.auth.signIn')
export const pendingMfa = {
  async verifyMfa() { return contractPending('identity.auth.verifyMfa') },
  async startMfaEnrollment() { return contractPending('identity.auth.mfaEnrollment.start') },
  async confirmMfaEnrollment() { return contractPending('identity.auth.mfaEnrollment.confirm') },
}
