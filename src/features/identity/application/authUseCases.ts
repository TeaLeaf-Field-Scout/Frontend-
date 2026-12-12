import type { SignInResult } from '../domain/session'
import { normaliseCompanyUserId, type SignInCredentials } from '../domain/signIn'

export type SignIn = (credentials: SignInCredentials) => Promise<SignInResult>

export function createSignIn<Result = SignInResult>(auth: { signIn: (credentials: SignInCredentials) => Promise<Result> }): (credentials: SignInCredentials) => Promise<Result> {
  return ({ userId, password }) => auth.signIn({ userId: normaliseCompanyUserId(userId), password })
}
