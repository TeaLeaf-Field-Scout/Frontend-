import { createContext, useContext } from 'react'
import type { Session } from '../../domain/session'

interface SessionContextValue {
  session: Session | null
  endLiveSession?: (session: Session) => Promise<void>
  setSession(session: Session | null): void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('SessionProvider is required')
  const { session, setSession } = context
  return {
    ...context,
    state: session ? { status: 'signed_in' as const, session } : { status: 'signed_out' as const },
    async signOut() {
      try {
        if (session?.source === 'api') await context.endLiveSession?.(session)
      } finally {
        setSession(null)
      }
    },
    expire: () => setSession(null),
    updateUser: (changes: Pick<Session['user'], 'fullName'>) => {
      if (session) setSession({ ...session, user: { ...session.user, ...changes } })
    },
  }
}

export function useCurrentSession() {
  const { session } = useSession()
  if (!session) throw new Error('Signed-in session required')
  return session
}
