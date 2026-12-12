import type { SyntheticInsightsReader } from '../../application/syntheticInsights'
import type { EstateExportSender } from '../../application/estateExport'
import type { ReportReader } from '../../application/reportPort'
import { createContext, useContext } from 'react'
import type { AnalyticsUseCases } from '../../application/ports'

import type { AnalyticsScope } from '../../domain/models'

export interface AnalyticsServices {
  readSyntheticInsights?: SyntheticInsightsReader
  localReports?: ReportReader
  localEstateExport?: EstateExportSender
  fixture?: { useCases: AnalyticsUseCases; scope: AnalyticsScope }
  /** True in fixture mode: screens label data as demonstration data. */
  demo: boolean
}

export const AnalyticsContext = createContext<AnalyticsServices | null>(null)

export function useAnalyticsServices(): AnalyticsServices {
  const services = useContext(AnalyticsContext)
  if (!services) throw new Error('Analytics services are unavailable')
  return services
}
