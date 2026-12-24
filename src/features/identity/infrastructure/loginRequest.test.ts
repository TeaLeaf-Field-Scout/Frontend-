import axios from 'axios'
import { expect, it } from 'vitest'
import { createHttpClient } from '@/shared/api'
import { createSignIn } from '../application/authUseCases'
import { createLiveHttpAuthAdapter } from './httpAuthAdapter'

it('serializes the one-time authorization only on the enrollment submission', async () => {
  const authorization = 'A'.repeat(41) + '-_'
  const submissions: unknown[] = []
  const instance = axios.create({
    adapter: async (request) => {
      const body = JSON.parse(request.data)
      submissions.push({
        path: request.url,
        method: request.method,
        user: body.companyUserId,
        application: body.application,
        present: Object.hasOwn(body, 'enrollmentAuthorization'),
        matches: body.enrollmentAuthorization === authorization,
      })
      // Stop after real Axios serialization, before any network request.
      throw new Error('Serialization inspected')
    },
  })
  const http = createHttpClient({ baseUrl: 'https://identity.invalid', timeoutMs: 1000, getAccessToken: () => null }, instance)
  const signIn = createSignIn(createLiveHttpAuthAdapter(http))
  const credentials = { userId: ' usr-100 ', password: 'test-only' }
  await expect(signIn(credentials)).rejects.toThrow()
  await expect(signIn({ ...credentials, enrollmentAuthorization: authorization })).rejects.toThrow()
  const login = { path: '/api/v1/auth/login', method: 'post', user: 'USR-100', application: 'web' }
  expect(submissions).toEqual([
    { ...login, present: false, matches: false },
    { ...login, present: true, matches: true },
  ])
})
