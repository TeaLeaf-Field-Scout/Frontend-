import { createPasswordRecoveryUseCases, createSignIn } from '@/features/identity'
import { createPendingPasswordRecoveryAdapter, pendingSignIn } from '@/features/identity/http'

export const signIn = createSignIn({ signIn: pendingSignIn })

export const passwordRecovery = createPasswordRecoveryUseCases(createPendingPasswordRecoveryAdapter())
