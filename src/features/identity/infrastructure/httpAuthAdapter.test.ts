import { createHttpAccountAdapter } from './httpIdentityAdapters'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpClient } from '@/shared/api'
import { canManageIdentity, clearAccessToken, createLiveHttpAuthAdapter, getAccessToken } from './httpAuthAdapter'

function fakeHttp(response: unknown) {
  const post = vi.fn().mockResolvedValue(response)
  const client = {
    get: vi.fn(),
    post,
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  } as unknown as HttpClient
  return { client, post }
}

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  companyUserId: 'USR-100',
  fullName: 'Supervisor Example',
  role: 'SUPERVISOR',
}

describe('live Identity authentication adapter', () => {
  beforeEach(() => clearAccessToken())

  it('maps Company User ID and explicitly requests web application access', async () => {
    const { client, post } = fakeHttp({
      accessToken: 'synthetic-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user,
    })
    const auth = createLiveHttpAuthAdapter(client)

    const result = await auth.signIn({ userId: 'USR-100', password: 'synthetic-password' })

    expect(post).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      { companyUserId: 'USR-100', password: 'synthetic-password', application: 'web' },
      expect.anything(),
      { signal: undefined },
    )
    expect(result).toMatchObject({ status: 'signed_in', session: { user: { role: 'SUPERVISOR' } } })
    expect(getAccessToken()).toBe('synthetic-access-token')
  })

  it('accepts a pending Administrator MFA challenge without creating a session token', async () => {
    const challenge = { status: 'mfa_required', challenge: { challengeId: 'synthetic-challenge' } }
    const { client } = fakeHttp(challenge)

    await expect(createLiveHttpAuthAdapter(client).signIn({
      userId: 'USR-100',
      password: 'synthetic-password',
    })).resolves.toEqual(challenge)
    expect(getAccessToken()).toBeNull()
  })

  it('submits the temporary enrollment authorization only with the login request', async () => {
    const enrollment = {
      status: 'mfa_enrollment_required',
      enrollment: { enrollmentId: 'synthetic-enrollment' },
    }
    const { client, post } = fakeHttp(enrollment)

    await expect(createLiveHttpAuthAdapter(client).signIn({
      userId: 'USR-100',
      password: 'synthetic-password',
      enrollmentAuthorization: 'synthetic-one-time-grant',
    })).resolves.toEqual(enrollment)

    expect(post).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      {
        companyUserId: 'USR-100',
        password: 'synthetic-password',
        application: 'web',
        enrollmentAuthorization: 'synthetic-one-time-grant',
      },
      expect.anything(),
      { signal: undefined },
    )
    expect(getAccessToken()).toBeNull()
  })

  it('rejects a password-only Administrator session as an inconsistent response', async () => {
    const { client } = fakeHttp({
      accessToken: 'synthetic-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { ...user, role: 'ADMINISTRATOR' },
    })

    await expect(createLiveHttpAuthAdapter(client).signIn({
      userId: 'USR-100',
      password: 'synthetic-password',
    })).rejects.toMatchObject({ kind: 'contract_mismatch' })
    expect(getAccessToken()).toBeNull()
  })
})

it('uses the signed-in account password endpoint without sending a user identifier', async () => {
  const { client, post } = fakeHttp(undefined)
  const change = { currentPassword: 'test-current', newPassword: 'test-replacement' }
  await createHttpAccountAdapter(client).changePassword(user.id, change)
  expect(post).toHaveBeenCalledWith('/api/v1/auth/password/change', change, expect.anything())
})

it('requests server logout and clears local state even if the request fails', async () => {
  const { client, post } = fakeHttp({ accessToken: 'synthetic', tokenType: 'Bearer', expiresIn: 900, user })
  const auth = createLiveHttpAuthAdapter(client)
  const result = await auth.signIn({ userId: user.companyUserId, password: 'test-only' })
  if (result.status !== 'signed_in') throw new Error('Expected signed-in test session')
  post.mockRejectedValueOnce(new Error('offline'))
  await expect(auth.signOut(result.session)).rejects.toThrow('offline')
  expect(post).toHaveBeenLastCalledWith('/api/v1/auth/logout', {}, expect.anything())
  expect(getAccessToken()).toBeNull()
})

describe('live administration access', () => {
  const authorized = {
    userId: user.id,
    role: 'ADMINISTRATOR',
    authenticationMethods: ['pwd', 'otp'],
    permissions: ['identity.users.manage'],
    expiresAt: '2099-01-01T00:00:00Z',
  }

  it.each([
    [{}, true],
    [{ userId: '00000000-0000-4000-8000-000000000002' }, false],
    [{ role: 'SUPERVISOR' }, false],
    [{ authenticationMethods: ['pwd'] }, false],
    [{ permissions: [] }, false],
    [{ expiresAt: '2020-01-01T00:00:00Z' }, false],
  ] as const)('checks the current authorization context with %o', async (changes, expected) => {
    const { client } = fakeHttp(undefined)
    vi.mocked(client.get).mockResolvedValue({ ...authorized, ...changes })
    await expect(canManageIdentity(user.id, undefined, client)).resolves.toBe(expected)
    expect(client.get).toHaveBeenCalledWith('/api/v1/auth/authorization-context', expect.anything(), { signal: undefined })
  })
})
