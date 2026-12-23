import { Navigate } from 'react-router'
import { Button, PageHeader } from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { SIGNED_IN_HOME, useSession } from '@/features/identity'
import { casesPaths } from '@/features/cases'
import { AppLayout } from '../layouts/AppLayout'
import { casesNavigation } from './casesRoutes'
import type { RoleNavigation } from './navigation'
import { reviewPreviewNavigation } from './reviewPreview'

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [
    { label: 'Overview', items: [{ label: 'Home', to: SIGNED_IN_HOME, icon: 'home', end: true }] },
    ...(import.meta.env.DEV ? reviewPreviewNavigation.groups : []),
  ],
}

export function SessionShell() {
  const { session } = useSession()
  const roleNavigation: RoleNavigation = {
    groups: [
      ...navigation.groups,
      ...(session?.user.role === 'DISEASE_EXPERT' ? casesNavigation.groups : []),
    ],
  }
  return <AppLayout navigation={roleNavigation} demo={session?.source === 'fixtures'} />
}

export function HomePage() {
  const { session, setSession } = useSession()
  if (session?.user.role === 'DISEASE_EXPERT') {
    return <Navigate to={casesPaths.dashboard} replace />
  }
  return (
    <PageHeader
      title={title}
      subtitle={session ? ROLE_LABELS[session.user.role] : undefined}
      actions={<Button variant="secondary" onClick={() => setSession(null)}>Sign Out</Button>}
    />
  )
}
