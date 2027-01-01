import { lazy, Suspense } from 'react'
import { AnalyticsContext } from '@/features/analytics'
import { analyticsNavigation } from './analyticsRoutes'
import { contractPending } from '@/shared/api'
import { useEffect, useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../providers/queryClient'
import { usePersonalProfile } from '@/features/identity'
import { useQuery } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { canManageIdentity, readWorkspaceAccess } from '@/features/identity/http'
import { Button, Card, PageHeader, useToast } from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { AccessDeniedPage, ROLE_HOME_PATH, SIGNED_IN_HOME, useSession } from '@/features/identity'
import { casesPaths } from '@/features/cases'
import { AppLayout } from '../layouts/AppLayout'
import { casesNavigation } from './casesRoutes'
import { ADMIN_NAVIGATION, type RoleNavigation } from './navigation'
import { reviewPreviewNavigation } from './reviewPreview'

const AnalyticsDashboard = lazy(async () => ({ default: (await import('@/features/analytics/pages')).AnalyticsDashboardPage }))
const ReviewDashboard = lazy(async () => ({ default: (await import('@/features/review/pages')).ReviewWorkspace }))
const reporting = { demo: false, localReports: async () => contractPending('analytics.authorizedReports') }

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [
    { label: 'Home', items: [{ label: 'Home', to: SIGNED_IN_HOME, icon: 'home', end: true }] },
    ...(import.meta.env.DEV &&
    import.meta.env.VITE_DATA_SOURCE === 'fixtures'
      ? reviewPreviewNavigation.groups
      : []),
  ],
}

export function SessionShell() {
  const { session } = useSession()
  return session?.source === 'api'
    ? <PrivateShell key={session.user.id + session.signedInAt} />
    : <ShellLayout admin={session?.user.role === 'ADMINISTRATOR'} />
}

function PrivateShell() {
  const [client] = useState(() => createQueryClient())
  return <QueryClientProvider client={client}><SignedInShell /></QueryClientProvider>
}

function SignedInShell() {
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
    if (!access.data) return <Navigate to={SIGNED_IN_HOME} replace />
  }
  if (path === SIGNED_IN_HOME && access.data) return <Navigate to="/admin" replace />
  return <ShellLayout admin={access.isSuccess && access.data} />
}

function ShellLayout({ admin }: { admin: boolean }) {
  const { session } = useSession()
  if (session?.source === 'api') {
    return <PersonalLayout admin={admin} />
  }
  const menu: RoleNavigation = admin
    ? { ...ADMIN_NAVIGATION, groups: [...ADMIN_NAVIGATION.groups, ...navigation.groups] }
    : session?.user.role === 'DISEASE_EXPERT'
      ? { groups: [...navigation.groups, ...casesNavigation.groups] }
      : navigation
  return <AppLayout navigation={menu} demo={session?.source === 'fixtures'} />
}

function PersonalLayout({ admin }: { admin: boolean }) {
    const { session, signOut } = useSession()
    const navigate = useNavigate()
    const toast = useToast()
    const profile = usePersonalProfile()
    if (!session) return null
    const { role } = session.user
    const fullName = profile.data?.fullName ?? session.user.fullName
    const home = role === 'ADMINISTRATOR' && !admin ? SIGNED_IN_HOME : ROLE_HOME_PATH[role]
    const liveMenu: RoleNavigation = admin ? ADMIN_NAVIGATION : { groups: [
      ...(role === 'REPORTING_USER' ? analyticsNavigation(false).groups.slice(0, 1) :
        role === 'SUPERVISOR' ? [{ label: 'Review', items: [{ label: 'Dashboard', to: home, icon: 'columns' as const, end: true }] }] :
        [{ label: role === 'DISEASE_EXPERT' ? 'Cases' : 'Overview', items: [{ label: home === SIGNED_IN_HOME ? 'Home' : 'Dashboard', to: home, icon: 'home' as const, end: true }] }]),
      { label: 'Account', items: [{ label: 'My Profile', to: '/profile', icon: 'user' }] },
    ] }
    return <AppLayout navigation={liveMenu} account={{
      fullName, roleLabel: ROLE_LABELS[role], profileTo: '/profile',
      signOut: async () => {
        try { await signOut() } catch {
          toast.show({ tone: 'error', title: 'Signed out locally. Server session revocation could not be confirmed.' })
        }
        await navigate('/login', { replace: true })
      },
    }} />
}

// Owner services must supply real scoped data before mounting their workspace views.
export function WorkspaceHome() {
  const { session } = useSession()
  const profile = usePersonalProfile()
  const loading = <p role="status">Loading workspace...</p>
  const context = useQuery({
    queryKey: ['identity', 'workspace', session?.user.id, session?.signedInAt],
    queryFn: async ({ signal }) => {
      const access = await readWorkspaceAccess(signal)
      const now = Date.now()
      if (Date.parse(access.expiresAt) <= now) throw new Error('Workspace session expired')
      const deadlines = access.grants.filter(grant => grant.permission === 'review.queue.read_scoped')
        .map(grant => Date.parse(grant.expiresAt ?? access.expiresAt)).filter(end => end > now)
      return { ...access, queue: deadlines.length > 0, validUntil: Math.min(Date.parse(access.expiresAt), ...deadlines) }
    },
    retry: false, gcTime: 0, refetchInterval: 30000,
  })
  const [expiredAt, markExpired] = useState<number>()
  const deadline = context.data?.validUntil
  useEffect(() => {
    if (deadline === undefined) return
    const timer = window.setTimeout(() => markExpired(deadline), Math.max(0, deadline - Date.now()))
    return () => window.clearTimeout(timer)
  }, [deadline])
  if (context.isPending) return <p role="status">Checking workspace access...</p>
  if (context.isError) return <PageHeader title="Unable to verify workspace access"
    actions={<Button onClick={() => void context.refetch()}>Retry</Button>} />
  const { userId, role, queue, authenticationMethods } = context.data
  if (!session || userId !== session.user.id || role !== session.user.role ||
    !authenticationMethods.includes('pwd') || expiredAt === deadline) return <AccessDeniedPage />
  if (role === 'REPORTING_USER') return <Suspense fallback={loading}>
    <AnalyticsContext.Provider value={reporting}><AnalyticsDashboard /></AnalyticsContext.Provider>
  </Suspense>
  if (role === 'SUPERVISOR') {
    return <>
      <PageHeader title="Supervisor Dashboard" subtitle={profile.data?.fullName ?? session.user.fullName} />
      {queue ? <Suspense fallback={loading}><ReviewDashboard /></Suspense> :
        <Card title="Review access required">Ask your Administrator to assign review access for your estate and division.</Card>}
    </>
  }
  if (role !== 'DISEASE_EXPERT') return <AccessDeniedPage />
  return <>
    <PageHeader title="Expert Dashboard" subtitle={profile.data?.fullName ?? session.user.fullName} />
    <Card title="Workspace unavailable">The Cases module is unavailable in this build.</Card>
  </>
}

export function FixtureSupervisorHome() {
  const { session } = useSession()
  if (session?.source !== 'fixtures') return <AccessDeniedPage />
  return <><HomeHeader /><Outlet /></>
}

export function HomePage() {
  const { session } = useSession()
  if (session && (session.source === 'api' || (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures' && session.user.role === 'SUPERVISOR')) && session.user.role !== 'ADMINISTRATOR') {
    return <Navigate to={ROLE_HOME_PATH[session.user.role]} replace />
  }

    if (session?.user.role === 'DISEASE_EXPERT') {
    return <Navigate to={casesPaths.dashboard} replace />
  }
  return <HomeHeader />
}

function HomeHeader() {
  const { session, signOut } = useSession()
  const toast = useToast()

  async function onSignOut() {
    try {
      await signOut()
    } catch {
      toast.show({ tone: 'error', title: 'Signed out locally. Server session revocation could not be confirmed.' })
    }
  }
  if (session?.source === 'api') {
    return (
      <>
        <PageHeader
          title={session.user.fullName}
          subtitle={ROLE_LABELS[session.user.role]}
          actions={<Button variant="secondary" onClick={() => void onSignOut()}>Sign Out</Button>}
        />
        <Card title="Account access">
          <p>You do not have permission to access this page.</p>
        </Card>
      </>
    )
  }
  return (
    <PageHeader
      title={title}
      subtitle={session ? ROLE_LABELS[session.user.role] : undefined}
      actions={<Button variant="secondary" onClick={() => void onSignOut()}>Sign Out</Button>}
    />
  )
}
