import { DEVELOPMENT_ACCOUNTS, DEVELOPMENT_PASSWORD } from './infrastructure/developmentAccounts'
import { FixtureStore, FIXTURE_REFERENCE_DATE } from '@/fixtures'
import { fixedClock } from '@/shared/utilities/clock'
import { assembleAdministration } from './administration'
import { createFixtureAccessGrantAdapter } from './infrastructure/fixtureAccessGrantAdapter'
import { createFixtureAuditLogAdapter } from './infrastructure/fixtureAuditLogAdapter'
import { createFixtureConfigurationAdapter } from './infrastructure/fixtureConfigurationAdapter'
import { createFixtureAccountAdapter } from './infrastructure/fixtureAccountAdapter'
import { createFixtureIdentityAdminAdapter } from './infrastructure/fixtureIdentityAdminAdapter'

export function createDemoAdministration() {
  const store = new FixtureStore()
  store.write((db) => {
    for (const account of DEVELOPMENT_ACCOUNTS) {
      const template = db.users.find((user) => user.role === account.role)
      if (!template) continue
      const email = account.id.toLowerCase() + '@example.test'
      db.users.push({ ...structuredClone(template), id: account.id, fullName: account.fullName, email })
      db.credentials.push({ userId: account.id, username: account.id, email, password: DEVELOPMENT_PASSWORD })
    }
  })
  const clock = fixedClock(FIXTURE_REFERENCE_DATE)
  const options = { actorId: () => DEVELOPMENT_ACCOUNTS.find((account) => account.role === 'ADMINISTRATOR')?.id ?? null, clock }
  const identity = assembleAdministration({
    admin: createFixtureIdentityAdminAdapter(store, options),
    account: createFixtureAccountAdapter(store),
    accessGrants: createFixtureAccessGrantAdapter(store, options),
    auditLog: createFixtureAuditLogAdapter(store, options),
    configuration: createFixtureConfigurationAdapter(store, options),
  }, clock)
  return { ...identity, demo: true, simulateNextFailure: store.failNext.bind(store) }
}
