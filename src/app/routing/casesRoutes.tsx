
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
        {
          label: 'Disease Catalog',
          to: casesPaths.catalog,
          icon: 'book',
        },
        {
          label: 'AI Assistant',
          to: casesPaths.assistant,
          icon: 'flask',
        },
        {
          label: 'Case History',
          to: casesPaths.history,
          icon: 'history',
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

      // Disease Catalog routes
      {
        path: 'catalog',
        lazy: async () => {
          const { DiseaseCatalogPage } = await import('@/features/cases/pages')
          return { Component: DiseaseCatalogPage }
        },
      },
      {
        path: 'catalog/:diseaseId',
        lazy: async () => {
          const { DiseaseDetailPage } = await import('@/features/cases/pages')
          return { Component: DiseaseDetailPage }
        },
      },

      // AI Assistant routes
      {
        path: 'assistant',
        lazy: async () => {
          const { AiAssistantPage } = await import('@/features/cases/pages')
          return { Component: AiAssistantPage }
        },
      },
      {
        path: 'assistant/:diseaseId',
        lazy: async () => {
          const { AiAssistantPage } = await import('@/features/cases/pages')
          return { Component: AiAssistantPage }
        },
      },

      // Case History route
      {
        path: 'history',
        lazy: async () => {
          const { CaseHistoryPage } = await import('@/features/cases/pages')
          return { Component: CaseHistoryPage }
        },
      },

      // Dynamic Case routes
      {
        path: ':caseId',
        lazy: async () => {
          const { CaseDetailPage } = await import('@/features/cases/pages')
          return { Component: CaseDetailPage }
        },
      },
      {
        path: ':caseId/evidence',
        lazy: async () => {
          const { CaseEvidencePage } = await import('@/features/cases/pages')
          return { Component: CaseEvidencePage }
        },
      },
      {
        path: ':caseId/diagnose',
        lazy: async () => {
          const { RecordDiagnosisPage } = await import('@/features/cases/pages')
          return { Component: RecordDiagnosisPage }
        },
      },
      {
        path: ':caseId/diagnose/confirm',
        lazy: async () => {
          const { ConfirmDiagnosisPage } = await import('@/features/cases/pages')
          return { Component: ConfirmDiagnosisPage }
        },
      },
    ],
  },
]
