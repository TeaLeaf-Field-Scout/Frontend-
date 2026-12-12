import { createContext, useContext } from 'react'
import type { Session } from '../../domain/session'

interface SessionContextValue {
  session: Session | null
  setSession(session: Session | null): void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('SessionProvider is required')
  return context
}
