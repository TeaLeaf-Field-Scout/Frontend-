import { Navigate, type RouteObject } from 'react-router'
import type { IconName } from '@/shared/design-system'
import { ANALYTICS_PATHS, ANALYTICS_TITLES, analyticsDemo, analyticsDemoPath } from '@/features/analytics'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

const screens = [
  ['dashboard', 'AnalyticsDashboardPage', 'home'],
  ['estates', 'EstateOverviewPage', 'map'],
  ['divisions', 'DivisionOverviewPage', 'chart'],
  ['observations', 'ObservationStatisticsPage', 'chart'],
  ['diseases', 'DiseaseDistributionPage', 'pie'],
  ['trends', 'SuspectedVsConfirmedPage', 'trend'],
  ['bottlenecks', 'ReviewBottlenecksPage', 'clock'],
  ['filters', 'ReportingFiltersPage', 'filter'],
] as const satisfies readonly [keyof typeof ANALYTICS_PATHS, keyof typeof import('@/features/analytics/pages'), IconName][]

function pathFor(screen: keyof typeof ANALYTICS_PATHS, demo: boolean) {
  const path = ANALYTICS_PATHS[screen]
  return demo ? analyticsDemoPath(screen) : path
}

export function analyticsNavigation(demo: boolean): RoleNavigation {
  const items = screens.map(([screen, , icon]) => ({
    label: ANALYTICS_TITLES[screen].label, to: pathFor(screen, demo), icon, end: true,
  }))
  return { groups: [
    { label: 'Overview', items: items.slice(0, 1) },
    { label: 'Analytics', items: items.slice(1, -1) },
    { label: 'Reporting', items: items.slice(-1) },
  ] }
}

function analyticsRoutes(demo: boolean): RouteObject {
  const dashboard = pathFor('dashboard', demo)
  return {
    hydrateFallbackElement: <p role="status">Loading Analytics…</p>,
    lazy: async () => {
      const { AnalyticsShell } = await import('./AnalyticsShell')
      return { element: <AnalyticsShell demo={demo} navigation={analyticsNavigation(demo)} /> }
    },
    children: [
      ...screens.map(([screen, name]) => ({
        path: pathFor(screen, demo),
        handle: { breadcrumbs: screen === 'dashboard' ? [{ label: 'Analytics Dashboard' }] : [
          { label: 'Analytics Dashboard', to: dashboard }, { label: ANALYTICS_TITLES[screen].label },
        ] } satisfies RouteHandle,
        lazy: async () => ({ Component: (await import('@/features/analytics/pages'))[name] }),
      })),
      { path: pathFor('freshness', demo), element: <Navigate to={dashboard + '?freshness=details'} replace /> },
    ],
  }
}

export function createAnalyticsRoutes(): RouteObject[] {
  return [analyticsRoutes(false), ...(analyticsDemo ? [analyticsRoutes(true)] : [])]
}
