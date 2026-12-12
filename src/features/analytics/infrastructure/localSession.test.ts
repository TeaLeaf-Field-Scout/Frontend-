import { afterEach, describe, expect, it, vi } from 'vitest'

const csrfToken = 'a'.repeat(64)
const profile = { id: 'local-account', name: 'Reporting test account', reporting: true, signedInAt: '2026-10-21T04:30:00.000Z', csrfToken }

async function load(mode: string) {
  vi.resetModules()
  vi.stubEnv('VITE_ANALYTICS_MODE', mode)
  return import('./localSession')
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('local Analytics session adapter', () => {
  it('never requests a backend session in the synthetic demo', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const session = await load('demo')
    await expect(session.readLocalSession()).rejects.toMatchObject({ kind: 'contract_pending' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('restores a backend-verified session without storing credentials', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(profile))
    vi.stubGlobal('fetch', fetch)
    const session = await load('local')
    await expect(session.readLocalSession()).resolves.toEqual(profile)
    expect(fetch).toHaveBeenCalledWith('/api/v1/local-auth/session', expect.objectContaining({
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    }))
  })

  it('treats an expired cookie as signed out and rejects malformed session data', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ ...profile, csrfToken: '' }))
    vi.stubGlobal('fetch', fetch)
    const session = await load('local')
    await expect(session.readLocalSession()).resolves.toBeNull()
    await expect(session.readLocalSession()).rejects.toMatchObject({ kind: 'contract_mismatch' })
  })

  it('sends proof on logout and surfaces a rejected logout', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    const session = await load('local')
    await expect(session.signOutLocally(csrfToken)).rejects.toMatchObject({ kind: 'forbidden', status: 403 })
    await expect(session.signOutLocally(csrfToken)).resolves.toBeUndefined()
    expect(fetch).toHaveBeenCalledWith('/api/v1/local-auth/logout', expect.objectContaining({
      method: 'POST', headers: { 'x-tealeaf-csrf': csrfToken },
    }))
  })
})
