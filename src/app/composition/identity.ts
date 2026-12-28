import { createAccountActivationUseCases, createBrowserRememberedUserId, createPasswordRecoveryUseCases, createSignIn } from '@/features/identity'
import type { AuthPort } from '@/features/identity/application/ports'
import { createLiveAccountActivationAdapter, createLivePasswordRecoveryAdapter, createLiveHttpAuthAdapter } from '@/features/identity/infrastructure/httpAuthAdapter'
import { createPendingAccountActivationAdapter, createPendingPasswordRecoveryAdapter, pendingMfa, pendingSignIn } from '@/features/identity/http'

let signInAdapter: AuthPort['signIn']
const liveAuth = createLiveHttpAuthAdapter()
const apiMode = import.meta.env.VITE_DATA_SOURCE === 'api' && import.meta.env.MODE !== 'test'
if (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures') {
  signInAdapter = async (credentials) => {
    const { fixtureSignIn } = await import('@/features/identity/infrastructure/fixtureAuthAdapter')
    return fixtureSignIn(credentials)
  }
} else if (apiMode) {
  signInAdapter = liveAuth.signIn
} else {
  signInAdapter = pendingSignIn
}

export const signIn = createSignIn({ signIn: signInAdapter })
export const rememberedUserId = createBrowserRememberedUserId()
export const endLiveSession = apiMode ? liveAuth.signOut : undefined
export const mfaAuthentication = apiMode ? liveAuth : pendingMfa

export const passwordRecovery = createPasswordRecoveryUseCases(
  apiMode
    ? createLivePasswordRecoveryAdapter()
    : createPendingPasswordRecoveryAdapter(),
)
export const accountActivation = createAccountActivationUseCases(
  apiMode
    ? createLiveAccountActivationAdapter()
    : createPendingAccountActivationAdapter(),
)
