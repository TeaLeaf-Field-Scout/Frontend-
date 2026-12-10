import { contractPending } from '@/shared/api'
import type { SignIn } from '../application/authUseCases'

export const pendingSignIn: SignIn = async () => contractPending('identity.auth.signIn')
