import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { WebRole } from '@/shared/types'
import { AccessDeniedPage, useSession } from '@/features/identity'

export function RequireRole({ roles, children }: { roles: readonly WebRole[]; children: ReactNode }) {
  const { session } = useSession()
  const { pathname } = useLocation()

  if (!session) {
    return <Navigate to={{ pathname: '/login', search: new URLSearchParams({ next: pathname }).toString() }} replace />
  }

  if (!roles.includes(session.user.role)) {
    return <AccessDeniedPage />
  }

  return children
}
