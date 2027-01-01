import { CasesServicesProvider } from '@/features/cases'
import type { WebRole } from '@/shared/types'
import { casesServices } from '../composition/cases'
import { AppLayout } from '../layouts/AppLayout'
import type { RoleNavigation } from './navigation'
import { RequireRole } from './sessionGuards'

const DISEASE_EXPERT_ROLES: readonly WebRole[] = ['DISEASE_EXPERT']

interface CasesShellProps {
  readonly navigation: RoleNavigation
}

/**
 * Cases application shell.
 * Restricts access to Disease Experts and provides composed Cases services.
 */
export function CasesShell({ navigation }: CasesShellProps) {
  return (
    <RequireRole roles={DISEASE_EXPERT_ROLES}>
      <CasesServicesProvider services={casesServices}>
        <AppLayout navigation={navigation} demo={casesServices.demo} />
      </CasesServicesProvider>
    </RequireRole>
  )
}
