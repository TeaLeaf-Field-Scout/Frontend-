import { useQuery } from '@tanstack/react-query'
import { Navigate, useLocation } from 'react-router'
import { canManageIdentity } from '@/features/identity/http'
import { Button, PageHeader, useToast } from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { SIGNED_IN_HOME, useSession } from '@/features/identity'
import { casesPaths } from '@/features/cases'
import { AppLayout } from '../layouts/AppLayout'
import { casesNavigation } from './casesRoutes'
import { ADMIN_NAVIGATION, type RoleNavigation } from './navigation'
import { reviewPreviewNavigation } from './reviewPreview'

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [
    { label: 'Overview', items: [{ label: 'Home', to: SIGNED_IN_HOME, icon: 'home', end: true }] },
    ...(import.meta.env.DEV &&
    import.meta.env.VITE_DATA_SOURCE === 'fixtures'
      ? reviewPreviewNavigation.groups
      : []),
  ],
}

export function SessionShell() {
  const { session } = useSession()
  const { pathname } = useLocation()
  if (session?.source === 'api' && session.user.role === 'ADMINISTRATOR') {
    return <AdministratorShell userId={session.user.id} signedInAt={session.signedInAt} path={pathname} />
  }
  return <ShellLayout admin={session?.user.role === 'ADMINISTRATOR'} />
}

function AdministratorShell({ userId, signedInAt, path }: { userId: string; signedInAt: string; path: string }) {
  const access = useQuery({
    queryKey: ['identity', 'management-access', userId, signedInAt],
    queryFn: ({ signal }) => canManageIdentity(userId, signal),
    retry: false,
    gcTime: 0,
  })
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (access.isPending) return <p role="status">Checking administration access...</p>
    if (access.isError) {
      return (
        <PageHeader
          title="Unable to verify administration access"
          actions={<Button onClick={() => void access.refetch()}>Retry</Button>}
        />
      )
    }
    if (!access.data) return <PageHeader title="Access denied" />
  }
  return <ShellLayout admin={access.isSuccess && access.data} />
}

function ShellLayout({ admin }: { admin: boolean }) {
  const { session } = useSession()
  const menu: RoleNavigation = admin
    ? { ...ADMIN_NAVIGATION, groups: [...ADMIN_NAVIGATION.groups, ...navigation.groups] }
    : session?.user.role === 'DISEASE_EXPERT'
      ? { groups: [...navigation.groups, ...casesNavigation.groups] }
      : navigation
  return <AppLayout navigation={menu} demo={session?.source === 'fixtures'} />
}

export function HomePage() {
  const { session, signOut } = useSession()
  const toast = useToast()

  if (session?.user.role === 'DISEASE_EXPERT') {
    return <Navigate to={casesPaths.dashboard} replace />
  }

  async function onSignOut() {
    try {
      await signOut()
    } catch {
      toast.show({ tone: 'error', title: 'Signed out locally. Server session revocation could not be confirmed.' })
    }
  }

  return (
    <PageHeader
      title={title}
      subtitle={session ? ROLE_LABELS[session.user.role] : undefined}
      actions={<Button variant="secondary" onClick={() => void onSignOut()}>Sign Out</Button>}
    />
  )
}
