import type { SignInResult } from '../domain/session'
import { normaliseCompanyUserId, type SignInCredentials } from '../domain/signIn'

export type SignIn = (credentials: SignInCredentials) => Promise<SignInResult>

export function createSignIn(auth: { signIn: SignIn }): SignIn {
  return ({ userId, password }) => auth.signIn({ userId: normaliseCompanyUserId(userId), password })
}
