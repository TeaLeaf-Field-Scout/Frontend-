import { AppError } from '@/shared/api'
import type { SignIn } from '../application/authUseCases'
import { INVALID_CREDENTIALS } from '../domain/session'
import { DEVELOPMENT_ACCOUNTS, DEVELOPMENT_PASSWORD } from './developmentAccounts'

export const fixtureSignIn: SignIn = async ({ userId, password }) => {
  const user = DEVELOPMENT_ACCOUNTS.find((account) => account.id === userId)
  if (!user || password !== DEVELOPMENT_PASSWORD) {
    throw new AppError('validation', 'The User ID or password is incorrect.', { code: INVALID_CREDENTIALS })
  }

  return {
    status: 'signed_in',
    session: { user: { ...user }, source: 'fixtures', signedInAt: new Date().toISOString() },
  }
}
