import { liveManagement } from './infrastructure/liveManagement'
import { apiOrigin } from '@/shared/config/api'
import { createHttpClient } from '@/shared/api'
import { systemClock } from '@/shared/utilities/clock'
import { createAccountUseCases, createIdentityAdminUseCases } from './application/identityUseCases'
import { createAuditLogUseCases, createConfigurationUseCases } from './application/configurationUseCases'
import { createAccessGrantUseCases } from './application/accessGrantUseCases'
import { createHttpAccountAdapter, createHttpAccountProvisioningAdapter, createHttpIdentityAdminAdapter } from './infrastructure/httpIdentityAdapters'
import { createPendingAccessGrantAdapter } from './infrastructure/pendingAccessGrantAdapter'
import { createPendingAuditLogAdapter, createPendingConfigurationAdapter } from './infrastructure/pendingConfigurationAdapters'
import type { IdentityServices } from './presentation/services/identityServices'
import { getAccessToken } from './infrastructure/httpAuthAdapter'

export function createAdministration(): IdentityServices {
  const http = createHttpClient({ baseUrl: () => apiOrigin('identity'), timeoutMs: 15000, getAccessToken })
  const services = assembleAdministration({
    admin: createHttpIdentityAdminAdapter(http),
    account: createHttpAccountAdapter(http),
    auditLog: createPendingAuditLogAdapter(),
    configuration: createPendingConfigurationAdapter(),
    accessGrants: createPendingAccessGrantAdapter(),
  })
  return import.meta.env.VITE_DATA_SOURCE === 'api' && import.meta.env.MODE !== 'test'
    ? { ...services, live: liveManagement(http), provisionAccount: createHttpAccountProvisioningAdapter(http) }
    : services
}

export function assembleAdministration(ports: {
  admin: Parameters<typeof createIdentityAdminUseCases>[0]
  account: Parameters<typeof createAccountUseCases>[0]
  auditLog: Parameters<typeof createAuditLogUseCases>[0]
  configuration: Parameters<typeof createConfigurationUseCases>[0]
  accessGrants: Parameters<typeof createAccessGrantUseCases>[0]
}, clock = systemClock): IdentityServices {
  return {
    admin: createIdentityAdminUseCases(ports.admin, clock),
    account: createAccountUseCases(ports.account),
    auditLog: createAuditLogUseCases(ports.auditLog),
    configuration: createConfigurationUseCases(ports.configuration),
    accessGrants: createAccessGrantUseCases(ports.accessGrants),
    clock,
    demo: false,
    simulateNextFailure: null,
  }
}
