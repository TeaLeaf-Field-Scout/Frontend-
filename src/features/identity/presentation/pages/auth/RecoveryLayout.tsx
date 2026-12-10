import { useState } from 'react'
import { Outlet } from 'react-router'
import type { PasswordRecoveryUseCases } from '../../../application/passwordRecovery'
import type { PasswordRecoveryRequest, ResetAuthorization } from '../../../domain/authFlows'

interface RecoveryState {
  recovery: PasswordRecoveryRequest | null
  reset: ResetAuthorization | null
}

export interface RecoveryFlow extends RecoveryState {
  service: PasswordRecoveryUseCases
  update(patch: Partial<RecoveryState>): void
  clear(): void
}

const emptyFlow: RecoveryState = { recovery: null, reset: null }

export function RecoveryLayout({ service }: { service: PasswordRecoveryUseCases }) {
  // Backend-issued references live only while the recovery routes are mounted.
  const [flow, setFlow] = useState(emptyFlow)
  const context: RecoveryFlow = {
    ...flow,
    service,
    update: (patch) => setFlow((current) => ({ ...current, ...patch })),
    clear: () => setFlow(emptyFlow),
  }

  return <Outlet context={context} />
}
