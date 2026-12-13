import type { BreadcrumbItem } from '@/shared/components'
import type { Params } from 'react-router'

/** Route metadata read by the top bar. Pages showing a record refine it with usePageBreadcrumbs. */
export interface RouteHandle {
  breadcrumbs: BreadcrumbItem[] | ((params: Params, search: string, state: unknown) => BreadcrumbItem[])
}
