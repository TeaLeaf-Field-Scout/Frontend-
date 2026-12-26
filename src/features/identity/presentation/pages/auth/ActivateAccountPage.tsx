import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { isAppError } from '@/shared/api'
import { Banner, Button, ButtonLink, PasswordField } from '@/shared/components'
import {
  ACTIVATION_TOKEN_EXPIRED,
  ACTIVATION_TOKEN_INVALID,
  ACTIVATION_TOKEN_USED,
  type ActivationInvitation,
} from '../../../domain/authFlows'
import type { AccountActivationUseCases } from '../../../application/authFlowUseCases'
import { useAuthFlow } from '../../session/authFlowContext'
import { AuthCard, FailureBanner } from './AuthCard'
import { passwordResolver, type AuthOutcomeState, type PasswordValues } from './authForms'
import { describeAuthFailure, fieldErrorsOf, type AuthFailure } from './authMessages'
import { MIN_PASSWORD_LENGTH } from '../../../domain/passwordRules'
import styles from './AuthFlow.module.css'

const MAX_PASSWORD_LENGTH = 256

type LinkProblem = 'missing' | 'invalid' | 'expired' | 'used'

const LINK_PROBLEMS: Record<LinkProblem, { title: string; message: string }> = {
  missing: { title: 'Activation link required', message: 'Open the activation link from your invitation to set up your account.' },
  invalid: { title: 'Invalid activation link', message: 'This activation link is not valid. Ask your company Administrator for a new invitation.' },
  expired: { title: 'Activation link expired', message: 'This activation link has expired. Ask your company Administrator for a new invitation.' },
  used: { title: 'Activation link already used', message: 'This account has already been activated. Log in with your User ID and password.' },
}

function linkProblemOf(error: unknown): LinkProblem | null {
  if (!isAppError(error)) return null
  if (error.code === ACTIVATION_TOKEN_EXPIRED) return 'expired'
  if (error.code === ACTIVATION_TOKEN_USED) return 'used'
  if (error.code === ACTIVATION_TOKEN_INVALID || error.kind === 'not_found') return 'invalid'
  return null
}

type Load =
  | { status: 'loading' }
  | { status: 'ready'; invitation: ActivationInvitation }
  | { status: 'problem'; problem: LinkProblem }
  | { status: 'failed'; failure: AuthFailure; retry: boolean }

/**
 * AUTH-08 Activate Your Account: an employee opens the invitation link, the backend
 * validates its token, and the employee sets a password. Administrators then enrol an
 * authenticator (AUTH-03). The token is read once, kept in memory and removed from the
 * address bar so it is not left in history.
 */
export function ActivateAccountPage({ activation }: { activation: AccountActivationUseCases }) {
  const flow = useAuthFlow()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [token] = useState(() => params.get('token')?.trim() || null)
  const [load, setLoad] = useState<Load>(token ? { status: 'loading' } : { status: 'problem', problem: 'missing' })
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const { register, handleSubmit, setError, formState } = useForm<PasswordValues>({
    defaultValues: { newPassword: '', confirmPassword: '' },
    mode: 'onTouched',
    resolver: async (values, context, options) => {
      const result = await passwordResolver(values, context, options)
      // Count Unicode characters and presentation sequences as the activation DTO does.
      const length = Array.from(values.newPassword.replace(/([^\uFE0E\uFE0F])[\uFE0E\uFE0F]/gu, '$1')).length
      if (length && (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH)) {
        const message = length < MIN_PASSWORD_LENGTH
          ? `Use at least ${MIN_PASSWORD_LENGTH} characters`
          : `Use no more than ${MAX_PASSWORD_LENGTH} characters`
        return { values: {}, errors: { ...result.errors, newPassword: { type: 'length', message } } }
      }
      return result
    },
  })

  useEffect(() => {
    if (!params.has('token')) return
    const remaining = new URLSearchParams(params)
    remaining.delete('token')
    setParams(remaining, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    activation.validateInvitation(token, controller.signal).then(
      (invitation) => {
        if (!controller.signal.aborted) setLoad({ status: 'ready', invitation })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const problem = linkProblemOf(error)
        const failure = describeAuthFailure(error, 'Account activation')
        const retry = !failure.restart && !(isAppError(error) && error.kind === 'contract_pending')
        setLoad(problem ? { status: 'problem', problem } : { status: 'failed', failure, retry })
      },
    )
    return () => controller.abort()
  }, [token, activation, attempt])

  const onSubmit = handleSubmit(async ({ newPassword, confirmPassword }) => {
    if (!token) return
    setFailure(null)
    try {
      const result = await activation.activate(token, newPassword, confirmPassword)
      flow.clear()
      if (result.status === 'mfa_enrollment_required') {
        flow.update({ enrollment: { enrollment: result.enrollment, next: null }, mfa: null })
        navigate('/login/mfa-setup', { replace: true })
      } else {
        navigate('/login', { replace: true, state: { outcome: 'activated' } satisfies AuthOutcomeState })
      }
    } catch (error) {
      const problem = linkProblemOf(error)
      if (problem) return setLoad({ status: 'problem', problem })
      const fields = fieldErrorsOf(error)
      const known = (['newPassword', 'confirmPassword'] as const).filter((field) => fields[field])
      for (const field of known) setError(field, { message: fields[field] }, { shouldFocus: field === known[0] })
      if (known.length === 0) setFailure(describeAuthFailure(error, 'Account activation'))
    }
  })

  if (load.status === 'problem') {
    const problem = LINK_PROBLEMS[load.problem]
    return (
      <AuthCard title={problem.title}>
        <Banner tone="warning">{problem.message}</Banner>
        <ButtonLink to="/login" replace className={styles.primary}>
          Back to Sign In
        </ButtonLink>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Activate Account" description="Create a password to get started." activation>
      {load.status === 'loading' && (
        <p className={styles.description} role="status">
          Checking your activation link…
        </p>
      )}
      {load.status === 'failed' && (
        <>
          <FailureBanner failure={load.failure} />
          {load.retry && (
            <Button
              variant="secondary"
              onClick={() => {
                setLoad({ status: 'loading' })
                setAttempt((count) => count + 1)
              }}
            >
              Try again
            </Button>
          )}
        </>
      )}
      {load.status === 'ready' && (
        <>
          {(load.invitation.fullName || load.invitation.companyUserId) && (
            <div className={styles.invitee}>
              {load.invitation.fullName && <strong>{load.invitation.fullName}</strong>}
              {load.invitation.companyUserId && <span>User ID: {load.invitation.companyUserId}</span>}
            </div>
          )}
          <FailureBanner failure={failure} />
          <form className={styles.form} onSubmit={onSubmit} noValidate aria-label="Set your password">
            <PasswordField
              label="New Password"
              appearance="auth"
              autoComplete="new-password"
              required
              hint={`Use ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.`}
              error={formState.errors.newPassword?.message}
              {...register('newPassword', { deps: 'confirmPassword' })}
            />
            <PasswordField
              label="Confirm Password"
              appearance="auth"
              autoComplete="new-password"
              required
              error={formState.errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <Button type="submit" loading={formState.isSubmitting} loadingLabel="Activating…" className={styles.primary}>
              Activate Account
            </Button>
          </form>
        </>
      )}
      <Link to="/login" className={styles.textLink}>Back to Sign In</Link>
    </AuthCard>
  )
}
