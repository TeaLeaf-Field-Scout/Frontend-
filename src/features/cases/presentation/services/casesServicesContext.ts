import { createContext, useContext } from 'react'
import type { CasesUseCases } from '../../application/casesUseCases'

export interface CasesServices {
  useCases: CasesUseCases
  demo: boolean
}

export const CasesServicesContext = createContext<CasesServices | null>(null)

export function useCasesServices(): CasesServices {
  const services = useContext(CasesServicesContext)

  if (!services) {
    throw new Error('Cases services are unavailable')
  }

  return services
}
