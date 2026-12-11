import { z } from 'zod'
import { AppError, kindForStatus } from '@/shared/api'
import type { SignInCredentials } from '@/features/identity'

export const localReporting = import.meta.env.DEV && import.meta.env.VITE_ANALYTICS_MODE === 'local'
export const analyticsDemo = import.meta.env.DEV && import.meta.env.VITE_ANALYTICS_MODE === 'demo'
export const localSessionExpired = 'tealeaf-local-auth-expired'

const profileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  reporting: z.boolean(),
  signedInAt: z.iso.datetime(),
  csrfToken: z.string().regex(/^[a-f0-9]{64}$/),
})
export type LocalProfile = z.infer<typeof profileSchema>

async function request(path: 'session' | 'login' | 'logout', options: RequestInit = {}) {
  if (!localReporting) throw new AppError('contract_pending', 'Local reporting is disabled.')
  const timeout = AbortSignal.timeout(15_000)
  return fetch('/api/v1/local-auth/' + path, {
    ...options,
    signal: options.signal ? AbortSignal.any([timeout, options.signal]) : timeout,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
  })
}

function responseError(response: Response, message: string) {
  return new AppError(kindForStatus(response.status), message, { status: response.status })
}

async function readProfile(response: Response): Promise<LocalProfile> {
  const result = profileSchema.safeParse(await response.json())
  if (!result.success) throw new AppError('contract_mismatch', 'Invalid local session response.')
  return result.data
}

export async function readLocalSession(signal?: AbortSignal): Promise<LocalProfile | null> {
  const response = await request('session', { signal })
  if (response.status === 401) return null
  if (!response.ok) throw responseError(response, 'Could not verify the reporting session.')
  return readProfile(response)
}

export async function signInLocally(credentials: SignInCredentials): Promise<void> {
  const response = await request('login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
  if (!response.ok) throw responseError(response, 'Local sign-in failed.')
  await readProfile(response)
}

export async function signOutLocally(csrfToken: string): Promise<void> {
  const response = await request('logout', { method: 'POST', headers: { 'x-tealeaf-csrf': csrfToken } })
  if (response.status !== 204 && response.status !== 401) {
    throw responseError(response, 'Could not confirm sign-out.')
  }
}
