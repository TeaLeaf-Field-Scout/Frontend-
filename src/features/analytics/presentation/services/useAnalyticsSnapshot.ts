import { useQuery } from '@tanstack/react-query'
import { useAnalyticsServices } from './analyticsServices'

/** This snapshot is available only through the explicitly synthetic preview. */
export function useAnalyticsSnapshot() {
  const { fixture } = useAnalyticsServices()
  if (!fixture) throw new Error('Analytics fixture services are unavailable')
  return useQuery({
    queryKey: ['analytics', 'demo-snapshot'],
    queryFn: ({ signal }) => fixture.useCases.loadSnapshot(fixture.scope, signal),
  })
}
