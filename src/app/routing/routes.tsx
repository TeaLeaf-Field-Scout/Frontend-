import type { RouteObject } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import { AppLayout } from '../layouts/AppLayout'
import type { RoleNavigation } from './navigation'
import { reviewPreviewNavigation, reviewPreviewRoutes } from './reviewPreview'
import type { RouteHandle } from './routeHandle'

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [{ label: 'Overview', items: [{ label: 'Home', to: '/', icon: 'home', end: true }] }],
}

export function createAppRoutes(): RouteObject[] {
  return [{
    element: <AppLayout navigation={import.meta.env.DEV ? reviewPreviewNavigation : navigation} />,
    children: [
      ...(import.meta.env.DEV ? reviewPreviewRoutes : [{
        index: true,
        element: <PageHeader title={title} />,
        handle: { breadcrumbs: [{ label: 'Home' }] } satisfies RouteHandle,
      } satisfies RouteObject]),
      {
        path: '*',
        element: (
          <Card>
            <EmptyState
              title="Page not found"
              message="This address does not match any page in TeaLeaf Field Scout."
              action={<ButtonLink to="/" variant="secondary">Go home</ButtonLink>}
            />
          </Card>
        ),
        handle: { breadcrumbs: [{ label: 'Page not found' }] } satisfies RouteHandle,
      },
    ],
  }]
}
