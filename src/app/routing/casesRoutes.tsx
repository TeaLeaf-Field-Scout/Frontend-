import type { RouteObject } from 'react-router'
import { casesPaths } from '@/features/cases'
import { CasesShell } from './CasesShell'
import type { RoleNavigation } from './navigation'

/** Sidebar navigation for the Disease Expert module. */
export const casesNavigation: RoleNavigation = {
  groups: [
    {
      label: 'Expert workspace',
      items: [
        {
          label: 'Expert Dashboard',
          to: casesPaths.dashboard,
          icon: 'home',
          end: true,
        },
        {
          label: 'Assigned Cases',
          to: casesPaths.assigned,
          icon: 'inbox',
        },
        {
          label: 'Pending Case Links',
          to: casesPaths.referrals,
          icon: 'send',
        },
      ],
    },
  ],
}

/** Lazy-loaded route tree belonging to the Cases module. */
export const casesRoutes: RouteObject[] = [
  {
    path: casesPaths.dashboard,
    element: <CasesShell navigation={casesNavigation} />,
    children: [
      {
        index: true,
        lazy: async () => {
          const { ExpertDashboardPage } = await import('@/features/cases/pages')
          return { Component: ExpertDashboardPage }
        },
      },
      {
        path: 'assigned',
        lazy: async () => {
          const { AssignedCasesPage } = await import('@/features/cases/pages')
          return { Component: AssignedCasesPage }
        },
      },
      {
        path: 'referrals',
        children: [
          {
            index: true,
            lazy: async () => {
              const { PendingCaseLinkPage } = await import('@/features/cases/pages')
              return { Component: PendingCaseLinkPage }
            },
          },
          {
            path: ':referralId',
            lazy: async () => {
              const { PendingCaseLinkPage } = await import('@/features/cases/pages')
              return { Component: PendingCaseLinkPage }
            },
          },
        ],
      },
    ],
  },
]
