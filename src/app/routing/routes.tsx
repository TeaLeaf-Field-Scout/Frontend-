import { Navigate, Outlet, type RouteObject } from 'react-router'
import { ButtonLink, Card, EmptyState } from '@/shared/components'
import { WEB_ROLES } from '@/shared/types'
import { AuthFlowProvider, SessionProvider, SIGNED_IN_HOME } from '@/features/identity'
import { localReporting } from '@/features/analytics'
import { accountActivation, mfaAuthentication, passwordRecovery, rememberedUserId, signIn } from '../composition/identity'
import { AppLayout } from '../layouts/AppLayout'
import { createAnalyticsRoutes } from './analyticsRoutes'
import { HomePage, SessionShell } from './SessionShell'
import {
  reviewPreviewNavigation,
  reviewPreviewRoutes,
} from './reviewPreview'
import type { RouteHandle } from './routeHandle'
import { RequireRole } from './sessionGuards'

function appRoutes(): RouteObject[] {
  return [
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
    ...createAnalyticsRoutes(),
    // Keep the existing read-only fixture workspace and its navigation isolated.
    ...(import.meta.env.DEV ? [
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
      element: <SessionProvider><AuthFlowProvider><Outlet /></AuthFlowProvider></SessionProvider>,
      children: appRoutes(),
    },
  ]
}
