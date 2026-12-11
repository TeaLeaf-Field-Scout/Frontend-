import { useState, type ReactNode } from 'react'
import type { Session } from '../../domain/session'
import { SessionContext } from './sessionContext'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  return <SessionContext.Provider value={{ session, setSession }}>{children}</SessionContext.Provider>
}
