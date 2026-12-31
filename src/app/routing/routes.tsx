import { Navigate, Outlet, type RouteObject } from 'react-router'
import { ButtonLink, Card, EmptyState } from '@/shared/components'
import { WEB_ROLES } from '@/shared/types'
import { createAdministration, IdentityServicesContext, AuthFlowProvider, SessionProvider, ROLE_HOME_PATH, SIGNED_IN_HOME } from '@/features/identity'
import { localReporting } from '@/features/analytics'
import { accountActivation, endLiveSession, mfaAuthentication, passwordRecovery, rememberedUserId, signIn } from '../composition/identity'
import { clearAccessToken, validateLiveCurrentUser } from '@/features/identity/http'
import { AppLayout } from '../layouts/AppLayout'
import { createAnalyticsRoutes } from './analyticsRoutes'
import { FixtureSupervisorHome, HomePage, SessionShell, WorkspaceHome } from './SessionShell'
import {
  loadPreviewLayout,
  loadPreviewDashboard,
  reviewPreviewNavigation,
  reviewPreviewRoutes,
} from './reviewPreview'
import type { RouteHandle } from './routeHandle'
import { RequireRole } from './sessionGuards'
import { casesRoutes } from './casesRoutes'


const administration = import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures'
  ? (await import('@/features/identity/fixtures')).createDemoAdministration()
  : createAdministration()

const loadIdentityPages = () => import('@/features/identity/administrationPages')
type IdentityPages = Awaited<ReturnType<typeof loadIdentityPages>>

function screen(path: string, label: string, page: { [K in keyof IdentityPages]: IdentityPages[K] extends React.ComponentType ? K : never }[keyof IdentityPages]): RouteObject {
  return {
    path,
    handle: { breadcrumbs: path.startsWith('/admin') ? [{ label: 'Administration', to: '/admin' }, { label }] : [{ label }] },
    lazy: async () => ({ Component: (await loadIdentityPages())[page] }),
  }
}

function userForm(path: string, mode: 'create' | 'edit'): RouteObject {
  return {
    path,
    handle: { breadcrumbs: [{ label: 'Administration', to: '/admin' }, { label: 'Users', to: '/admin/users' }, { label: mode === 'create' ? 'Create user' : 'Edit user' }] },
    lazy: async () => {
      const { UserFormPage } = await loadIdentityPages()
      return { element: <UserFormPage mode={mode} /> }
    },
  }
}

function appRoutes(): RouteObject[] {
  return [
    screen('/session-expired', 'Session expired', 'SessionExpiredPage'),
    { path: '/', element: <Navigate to="/login" replace /> },
    {
      path: '/login',
      hydrateFallbackElement: <p role="status">Loading sign-in…</p>,
      lazy: async () => {
        if (localReporting) {
          const { LoginRoute } = await import('./LoginRoute')
          return { Component: LoginRoute }
        }
        const { LoginPage } = await import('@/features/identity/pages')
        return { element: <LoginPage signIn={signIn} rememberedUserId={rememberedUserId} /> }
      },
    },
    {
      path: '/login/verify',
      hydrateFallbackElement: <p role="status">Loading verification…</p>,
      lazy: async () => {
        const { MfaVerifyPage } = await import('@/features/identity/pages')
        return { element: <MfaVerifyPage verifyMfa={mfaAuthentication.verifyMfa} /> }
      },
    },
    {
      path: '/login/mfa-setup',
      hydrateFallbackElement: <p role="status">Loading authenticator setup…</p>,
      lazy: async () => {
        const { MfaEnrollmentPage } = await import('@/features/identity/pages')
        return { element: <MfaEnrollmentPage startMfaEnrollment={mfaAuthentication.startMfaEnrollment} confirmMfaEnrollment={mfaAuthentication.confirmMfaEnrollment} /> }
      },
    },
    {
      path: '/forgot-password',
      hydrateFallbackElement: <p role="status">Loading password recovery…</p>,
      lazy: async () => {
        const { RecoveryLayout } = await import('@/features/identity/pages')
        return { element: <RecoveryLayout service={passwordRecovery} /> }
      },
      children: [
        { index: true, lazy: async () => ({ Component: (await import('@/features/identity/pages')).ForgotPasswordPage }) },
        { path: 'verify', lazy: async () => ({ Component: (await import('@/features/identity/pages')).RecoveryCodePage }) },
        { path: 'reset', lazy: async () => ({ Component: (await import('@/features/identity/pages')).ResetPasswordPage }) },
        { path: 'complete', lazy: async () => ({ Component: (await import('@/features/identity/pages')).PasswordResetSuccessPage }) },
      ],
    },
    {
      path: '/activate',
      hydrateFallbackElement: <p role="status">Loading account activation…</p>,
      lazy: async () => {
        const { ActivateAccountPage } = await import('@/features/identity/pages')
        return { element: <ActivateAccountPage activation={accountActivation} /> }
      },
    },
    ...(import.meta.env.VITE_DATA_SOURCE === 'api' && !localReporting ? [] : createAnalyticsRoutes()),
    ...(import.meta.env.VITE_DATA_SOURCE === 'api' && !localReporting ? [] : casesRoutes),
    // Keep the existing read-only fixture workspace and its navigation isolated.
    ...(import.meta.env.DEV &&
    import.meta.env.VITE_DATA_SOURCE === 'fixtures' ? [
      {
        element: <AppLayout navigation={reviewPreviewNavigation} />,
        children: reviewPreviewRoutes,
      },
    ] : []),
    {
      element: <SessionShell />,
      children: [
        {
          path: SIGNED_IN_HOME,
          element: <RequireRole roles={WEB_ROLES}><HomePage /></RequireRole>,
          handle: {
            breadcrumbs: [{ label: 'Home' }],
          } satisfies RouteHandle,
        },

        ...(import.meta.env.VITE_DATA_SOURCE === 'api' && !localReporting
          ? (['SUPERVISOR', 'DISEASE_EXPERT', 'REPORTING_USER'] as const).map(role => ({
              path: ROLE_HOME_PATH[role],
              element: <RequireRole roles={[role]}><WorkspaceHome /></RequireRole>,
            }))
          : []),
        ...(import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures' && !localReporting
          ? [{
              path: ROLE_HOME_PATH.SUPERVISOR,
              element: <RequireRole roles={['SUPERVISOR']}><FixtureSupervisorHome /></RequireRole>,
              children: [{ lazy: loadPreviewLayout, children: [{ index: true as const, lazy: loadPreviewDashboard }] }],
            }]
          : []),
        {
          element: <RequireRole roles={['ADMINISTRATOR']}><Outlet /></RequireRole>,
          children: [
            screen('/admin', 'Dashboard', 'AdminDashboardPage'),
            screen('/admin/users', 'Users', 'UsersPage'),
            userForm('/admin/users/new', 'create'),
            screen('/admin/users/:userId', 'User details', 'UserDetailPage'),
            userForm('/admin/users/:userId/edit', 'edit'),
            screen('/admin/users/:userId/scope', 'User scope', 'UserScopePage'),
            screen('/admin/estates', 'Estates', 'EstatesPage'),
            screen('/admin/estates/:estateId', 'Estate details', 'EstateDetailPage'),
            screen('/admin/divisions', 'Divisions', 'DivisionsPage'),
            screen('/admin/divisions/:divisionId', 'Division details', 'DivisionDetailPage'),
            screen('/admin/device-sessions', 'Active Sessions', 'DeviceSessionsPage'),
            screen('/admin/device-sessions/:sessionId/recovery', 'Session Recovery', 'SessionRecoveryPage'),
            screen('/admin/security', 'Security Center', 'SecurityCenterPage'),
            screen('/admin/audit-logs', 'Audit Logs', 'AuditLogsPage'),
            screen('/admin/settings', 'System Settings', 'SystemSettingsPage'),
            { path: '/admin/roles/:role?', element: <Navigate to="/admin/users" replace /> },
          ],
        },
        {
          element: <RequireRole roles={WEB_ROLES}><Outlet /></RequireRole>,
          children: [
            screen('/profile', 'My Profile', 'ProfilePage'),
            screen('/forbidden', 'Access denied', 'AccessDeniedPage'),
          ],
        },

        // Page not found
        {
          path: '*',
          element: (
            <Card>
              <EmptyState
                title="Page not found"
                message="This address does not match any page in TeaLeaf Field Scout."
                action={<ButtonLink to={SIGNED_IN_HOME} variant="secondary">Go home</ButtonLink>}
              />
            </Card>
          ),
          handle: { breadcrumbs: [{ label: 'Page not found' }] } satisfies RouteHandle,
        },
      ],
    },
  ]
}

export function createAppRoutes(): RouteObject[] {
  return [
    {
      element: <SessionProvider endLiveSession={endLiveSession} clearSessionToken={clearAccessToken} validateSession={validateLiveCurrentUser}><AuthFlowProvider>
        <IdentityServicesContext.Provider value={administration}><Outlet /></IdentityServicesContext.Provider>
      </AuthFlowProvider></SessionProvider>,
      children: appRoutes(),
    },
  ]
}
