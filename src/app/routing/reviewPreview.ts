import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

const previewRoot = '/dev/reviews'
export const dashboardPath = `${previewRoot}/dashboard`
export const queuePath = previewRoot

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
  groups: [
    {
      label: 'Review',
      items: [
        {
          label: 'Dashboard',
          to: dashboardPath,
          icon: 'columns',
          end: true,
        },
        {
          label: 'Observation Review',
          to: queuePath,
          icon: 'inbox',
          end: true,
        },
      ],
    },
  ],
}

export const reviewPreviewRoutes: RouteObject[] = [
  {
    path: previewRoot,
    lazy: async () => {
      const { ReviewPreviewLayout } = await import(
        '@/features/review/dev/ReviewPreviewLayout'
      )
      return { Component: ReviewPreviewLayout }
    },
    children: [
      {
        path: 'dashboard',
        lazy: async () => {
          const { ReviewDashboardPage } = await import(
            '@/features/review/presentation/pages/ReviewDashboardPage'
          )
          return {
            Component: () => createElement<{ queuePath?: string }>(ReviewDashboardPage, { queuePath }),
          }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review' },
            { label: 'Dashboard' },
          ],
        } satisfies RouteHandle,
      },
      {
        index: true,
        lazy: async () => {
          const { ReviewQueuePage } = await import(
            '@/features/review/presentation/pages/ReviewQueuePage'
          )
          return { Component: ReviewQueuePage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Observation Review' },
          ],
        } satisfies RouteHandle,
      },
    ],
  },
]
