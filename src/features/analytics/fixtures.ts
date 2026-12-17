import { createAnalyticsUseCases } from './application/analyticsUseCases'
import { createFixtureAnalyticsAdapter } from './infrastructure/fixtureAnalyticsAdapter'
import { FixtureStore } from './infrastructure/fixtureStore'
import { analyticsDemo } from './infrastructure/localSession'
import type { AnalyticsServices } from './presentation/services/analyticsServices'

export function createAnalyticsDemoServices(): AnalyticsServices {
  if (!analyticsDemo) throw new Error('Analytics demo is disabled')
  const store = new FixtureStore()
  const actorId = 'USR-013'
  const scope = store.read(db => db.users.find(user => user.id === actorId))
  if (!scope) throw new Error('Analytics demo scope is unavailable')
  const useCases = createAnalyticsUseCases(createFixtureAnalyticsAdapter(store, { actorId: () => actorId }))
  return { demo: true, fixture: { scope, useCases } }
}
