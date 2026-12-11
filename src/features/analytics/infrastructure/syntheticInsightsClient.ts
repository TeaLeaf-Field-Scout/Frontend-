import { syntheticInsightsSchema, type SyntheticInsightsReader } from '../application/syntheticInsights'
import { localSessionExpired } from './localSession'

export const readSyntheticInsights: SyntheticInsightsReader = async (query, signal) => {
  const response = await fetch('/api/v1/analytics/development/insights?' + query, { signal, cache: 'no-store', redirect: 'error' })
  if (response.status === 401) window.dispatchEvent(new Event(localSessionExpired))
  if (!response.ok) throw new Error('Synthetic insights unavailable')
  return syntheticInsightsSchema.parse(await response.json())
}
