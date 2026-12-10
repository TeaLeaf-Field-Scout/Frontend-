import { Navigate, type RouteObject } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import { passwordRecovery, signIn } from '../composition/identity'
import { AppLayout } from '../layouts/AppLayout'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [{ label: 'Overview', items: [{ label: 'Home', to: '/home', icon: 'home', end: true }] }],
}

export function createAppRoutes(): RouteObject[] {
  return [
    { path: '/', element: <Navigate to="/login" replace /> },
    {
      path: '/login',
      hydrateFallbackElement: <p role="status">Loading sign-in…</p>,
      lazy: async () => {
        const { LoginPage } = await import('@/features/identity/pages')
        return { element: <LoginPage signIn={signIn} /> }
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
      element: <AppLayout navigation={navigation} />,
      children: [
        {
          path: '/home',
          element: <PageHeader title={title} />,
          handle: { breadcrumbs: [{ label: 'Home' }] } satisfies RouteHandle,
        },
        {
          path: '*',
          element: (
            <Card>
              <EmptyState
                title="Page not found"
                message="This address does not match any page in TeaLeaf Field Scout."
                action={<ButtonLink to="/home" variant="secondary">Go home</ButtonLink>}
              />
            </Card>
          ),
          handle: { breadcrumbs: [{ label: 'Page not found' }] } satisfies RouteHandle,
        },
      ],
    },
  ]
}
