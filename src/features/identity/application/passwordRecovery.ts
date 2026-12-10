import { AppError } from '@/shared/api'
import { codeError, normaliseCode, type PasswordRecoveryRequest, type ResetAuthorization } from '../domain/authFlows'
import { newPasswordErrors } from '../domain/passwordRules'
import { normaliseCompanyUserId, userIdError } from '../domain/signIn'

export interface PasswordRecoveryPort {
  /** Always resolves with a request reference, whether or not the account exists. */
  requestReset(userId: string, signal?: AbortSignal): Promise<PasswordRecoveryRequest>
  resendCode(recovery: PasswordRecoveryRequest, signal?: AbortSignal): Promise<PasswordRecoveryRequest>
  verifyCode(recovery: PasswordRecoveryRequest, code: string, signal?: AbortSignal): Promise<ResetAuthorization>
  completeReset(authorization: ResetAuthorization, newPassword: string, signal?: AbortSignal): Promise<void>
}

function rejectPassword(newPassword: string, confirmPassword: string) {
  const errors = newPasswordErrors(newPassword, confirmPassword)
  rejectField('newPassword', errors.newPassword ?? null)
  rejectField('confirmPassword', errors.confirmPassword ?? null)
}

export interface PasswordRecoveryUseCases {
  requestReset(userId: string, signal?: AbortSignal): Promise<PasswordRecoveryRequest>
  resendCode(recovery: PasswordRecoveryRequest, signal?: AbortSignal): Promise<PasswordRecoveryRequest>
  verifyCode(recovery: PasswordRecoveryRequest, code: string, signal?: AbortSignal): Promise<ResetAuthorization>
  completeReset(authorization: ResetAuthorization, newPassword: string, confirmPassword: string, signal?: AbortSignal): Promise<void>
}

export function createPasswordRecoveryUseCases(port: PasswordRecoveryPort): PasswordRecoveryUseCases {
  return {
    async requestReset(userId, signal) {
      rejectField('userId', userIdError(userId))
      return port.requestReset(normaliseCompanyUserId(userId), signal)
    },
    resendCode(recovery, signal) {
      return port.resendCode(recovery, signal)
    },
    async verifyCode(recovery, code, signal) {
      rejectField('code', codeError(code))
      return port.verifyCode(recovery, normaliseCode(code), signal)
    },
    async completeReset(authorization, newPassword, confirmPassword, signal) {
      rejectPassword(newPassword, confirmPassword)
      await port.completeReset(authorization, newPassword, signal)
    },
  }
}

function rejectField(path: string, message: string | null) {
  if (message) throw new AppError('validation', message, { details: [{ path, message }] })
}
