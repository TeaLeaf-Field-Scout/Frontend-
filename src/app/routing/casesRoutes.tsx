import type { RouteObject } from 'react-router'
import { casesPaths } from '@/features/cases'
import { CasesShell } from './CasesShell'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

/** Sidebar navigation for the Disease Expert module (CASE-01 through CASE-11). */
export const casesNavigation: RoleNavigation = {
  searchPlaceholder: 'Search cases, observations, diseases',
  groups: [
    {
      label: 'Overview',
      items: [
        {
          label: 'Expert Dashboard',
          to: casesPaths.dashboard,
          icon: 'home',
          end: true,
        },
      ],
    },
    {
      label: 'Cases',
      items: [
        {
          label: 'Assigned Cases',
          to: casesPaths.assigned,
          icon: 'inbox',
        },
        {
          label: 'Pending Case Links',
          to: casesPaths.referrals,
          icon: 'link',
        },
        {
          label: 'Disease Catalog',
          to: casesPaths.catalog,
          icon: 'book',
        },
        {
          label: 'Case History',
          to: casesPaths.history,
          icon: 'history',
        },
        {
          label: 'AI Assistant',
          to: casesPaths.assistant,
          icon: 'flask',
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
        handle: {
          breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'Expert Dashboard' }],
        } satisfies RouteHandle,
      },
      {
        path: 'assigned',
        lazy: async () => {
          const { AssignedCasesPage } = await import('@/features/cases/pages')
          return { Component: AssignedCasesPage }
        },
        handle: {
          breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'Assigned Cases' }],
        } satisfies RouteHandle,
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
            handle: {
              breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'Pending Case Links' }],
            } satisfies RouteHandle,
          },
          {
            path: ':referralId',
            lazy: async () => {
              const { PendingCaseLinkPage } = await import('@/features/cases/pages')
              return { Component: PendingCaseLinkPage }
            },
            handle: {
              breadcrumbs: [
                { label: 'Cases', to: casesPaths.dashboard },
                { label: 'Pending Case Links', to: casesPaths.referrals },
                { label: 'Link Referral' },
              ],
            } satisfies RouteHandle,
          },
        ],
      },
      {
        path: 'catalog',
        lazy: async () => {
          const { DiseaseCatalogPage } = await import('@/features/cases/pages')
          return { Component: DiseaseCatalogPage }
        },
        handle: {
          breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'Disease Catalog' }],
        } satisfies RouteHandle,
      },
      {
        path: 'catalog/:diseaseId',
        lazy: async () => {
          const { DiseaseDetailPage } = await import('@/features/cases/pages')
          return { Component: DiseaseDetailPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'Disease Catalog', to: casesPaths.catalog },
            { label: 'Disease Detail' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: 'history',
        lazy: async () => {
          const { CaseHistoryPage } = await import('@/features/cases/pages')
          return { Component: CaseHistoryPage }
        },
        handle: {
          breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'Case History' }],
        } satisfies RouteHandle,
      },
      {
        path: 'assistant',
        lazy: async () => {
          const { AiAssistantPage } = await import('@/features/cases/pages')
          return { Component: AiAssistantPage }
        },
        handle: {
          breadcrumbs: [{ label: 'Cases', to: casesPaths.dashboard }, { label: 'AI Assistant' }],
        } satisfies RouteHandle,
      },
      {
        path: 'assistant/:diseaseId',
        lazy: async () => {
          const { AiAssistantPage } = await import('@/features/cases/pages')
          return { Component: AiAssistantPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'AI Assistant', to: casesPaths.assistant },
            { label: 'Disease Context' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: ':caseId',
        lazy: async () => {
          const { CaseDetailPage } = await import('@/features/cases/pages')
          return { Component: CaseDetailPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'Assigned Cases', to: casesPaths.assigned },
            { label: 'Case Detail' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: ':caseId/evidence',
        lazy: async () => {
          const { CaseEvidencePage } = await import('@/features/cases/pages')
          return { Component: CaseEvidencePage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'Assigned Cases', to: casesPaths.assigned },
            { label: 'Linked Evidence' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: ':caseId/diagnose',
        lazy: async () => {
          const { RecordDiagnosisPage } = await import('@/features/cases/pages')
          return { Component: RecordDiagnosisPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'Assigned Cases', to: casesPaths.assigned },
            { label: 'Record Diagnosis' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: ':caseId/diagnose/confirm',
        lazy: async () => {
          const { ConfirmDiagnosisPage } = await import('@/features/cases/pages')
          return { Component: ConfirmDiagnosisPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Cases', to: casesPaths.dashboard },
            { label: 'Assigned Cases', to: casesPaths.assigned },
            { label: 'Confirm Diagnosis' },
          ],
        } satisfies RouteHandle,
      },
    ],
  },
]
