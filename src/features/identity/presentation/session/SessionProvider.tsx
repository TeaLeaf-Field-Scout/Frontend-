import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '../../domain/session'
import type { PublicUser } from '../../domain/session'
import { SessionContext } from './sessionContext'

interface SessionProviderProps {
  children: ReactNode
  endLiveSession?: (session: Session) => Promise<void>
  clearSessionToken?: () => void
  validateSession?: (signal?: AbortSignal) => Promise<PublicUser | null>
}

export function SessionProvider({ children, endLiveSession, clearSessionToken, validateSession }: SessionProviderProps) {
  const [session, setSession] = useState<Session | null>(null)
  useEffect(() => {
    if (!session) {
      clearSessionToken?.()
      return
    }
    if (!session?.expiresAt) return
    const expiresAt = Date.parse(session.expiresAt)
    if (!Number.isFinite(expiresAt)) return
    const timeout = window.setTimeout(() => {
      clearSessionToken?.()
      setSession(null)
    }, Math.max(0, expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [session, clearSessionToken])
  useEffect(() => {
    if (!session?.accessToken || !validateSession) return
    const controller = new AbortController()
    void validateSession(controller.signal).then((user) => {
      if (controller.signal.aborted) return
      if (!user) {
        clearSessionToken?.()
        setSession(null)
        return
      }
      setSession((current) => current ? { ...current, user } : current)
    }).catch(() => {
      // Temporary network failures preserve the in-memory session.
    })
    return () => controller.abort()
  }, [session?.accessToken, validateSession, clearSessionToken])
  return <SessionContext.Provider value={{ session, setSession, endLiveSession }}>{children}</SessionContext.Provider>
}
