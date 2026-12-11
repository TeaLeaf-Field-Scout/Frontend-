import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ButtonLink, Card, EmptyState } from '@/shared/components'
import type { WebRole } from '@/shared/types'
import { useSession } from '@/features/identity'

export function RequireRole({ roles, children }: { roles: readonly WebRole[]; children: ReactNode }) {
  const { session } = useSession()
  const { pathname } = useLocation()

  if (!session) {
    return <Navigate to={{ pathname: '/login', search: new URLSearchParams({ next: pathname }).toString() }} replace />
  }

  if (!roles.includes(session.user.role)) {
    return (
      <Card>
        <EmptyState
          title="Access denied"
          message="Your role does not have access to this page."
          action={<ButtonLink to="/home" variant="secondary">Go home</ButtonLink>}
        />
      </Card>
    )
  }

  return children
}
