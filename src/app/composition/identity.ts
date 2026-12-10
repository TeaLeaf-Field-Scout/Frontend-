import { createSignIn } from '@/features/identity'
import { pendingSignIn } from '@/features/identity/http'

export const signIn = createSignIn({ signIn: pendingSignIn })
