import type { ReactNode } from 'react'
import { CasesServicesContext, type CasesServices } from './casesServicesContext'

export function CasesServicesProvider({
  services,
  children,
}: {
  services: CasesServices
  children: ReactNode
}) {
  return (
    <CasesServicesContext.Provider value={services}>
      {children}
    </CasesServicesContext.Provider>
  )
}
