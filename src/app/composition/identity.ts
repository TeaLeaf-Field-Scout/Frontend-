import { createAccountActivationUseCases, createBrowserRememberedUserId, createPasswordRecoveryUseCases, createSignIn, type SignIn } from '@/features/identity'
import { createPendingAccountActivationAdapter, createPendingPasswordRecoveryAdapter, pendingMfa, pendingSignIn } from '@/features/identity/http'

let signInAdapter: SignIn = pendingSignIn
if (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'fixtures') {
  signInAdapter = async (credentials) => {
    const { fixtureSignIn } = await import('@/features/identity/infrastructure/fixtureAuthAdapter')
    return fixtureSignIn(credentials)
  }
}

export const signIn = createSignIn({ signIn: signInAdapter })
export const rememberedUserId = createBrowserRememberedUserId()
export const mfaAuthentication = pendingMfa

export const passwordRecovery = createPasswordRecoveryUseCases(createPendingPasswordRecoveryAdapter())
export const accountActivation = createAccountActivationUseCases(createPendingAccountActivationAdapter())
