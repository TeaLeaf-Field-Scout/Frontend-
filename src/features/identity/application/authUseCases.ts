import { normaliseCompanyUserId, type SignInCredentials } from '../domain/signIn'

// This phase has no approved success response or session contract.
export type SignIn = (credentials: SignInCredentials) => Promise<never>

export function createSignIn(auth: { signIn: SignIn }): SignIn {
  return ({ userId, password }) => auth.signIn({ userId: normaliseCompanyUserId(userId), password })
}
