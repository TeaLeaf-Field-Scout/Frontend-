import { replace, type RouteObject } from 'react-router'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

const previewRoot = '/dev/reviews'
const dashboardPath = `${previewRoot}/dashboard`

/**
 * Review sidebar order and canonical production paths.
 * Dashboard            /reviews/dashboard
 * Observation Review   /reviews
 * Corrections          /reviews/corrections
 * Expert Referrals     /reviews/referrals
 * Quarantine           /quarantine
 * Decision History     /reviews/history
 *
 * Add preview links as their corresponding pages are migrated.
 */
export const reviewPreviewNavigation: RoleNavigation = {
  groups: [{ label: 'Review', items: [{ label: 'Dashboard', to: dashboardPath, icon: 'columns', end: true }] }],
}

export const reviewPreviewRoutes: RouteObject[] = [
  { index: true, loader: () => replace(dashboardPath) },
  {
    path: previewRoot,
    lazy: async () => {
      const { ReviewPreviewLayout } = await import('@/features/review/dev/ReviewPreviewLayout')
      return { Component: ReviewPreviewLayout }
    },
    children: [{
      path: 'dashboard',
      lazy: async () => {
        const { ReviewDashboardPage } = await import('@/features/review/presentation/pages/ReviewDashboardPage')
        return { Component: ReviewDashboardPage }
      },
      handle: { breadcrumbs: [{ label: 'Review' }, { label: 'Dashboard' }] } satisfies RouteHandle,
    }],
  },
]
