import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import logoMark from '@/assets/brand/logo-mark.png'
import { isAppError } from '@/shared/api'
import { Banner, Button, Checkbox, PasswordField, TextField } from '@/shared/components'
import { Icon, type IconName } from '@/shared/design-system'
import type { AuthPort, RememberedUserIdPort } from '../../../application/ports'
import { normaliseCompanyUserId, userIdError, type SignInCredentials } from '../../../domain/signIn'
import { signInDestination } from '../../../domain/signInDestination'
import { useSession } from '../../session/sessionContext'
import { useAuthFlow } from '../../session/authFlowContext'
import type { AuthOutcomeState } from './authForms'
import { describeAuthFailure, fieldErrorsOf, type AuthFailure } from './authMessages'
import styles from './LoginPage.module.css'

const signInSchema = z.object({
  userId: z.string().superRefine((value, context) => {
    const message = userIdError(value)
    if (message) context.addIssue({ code: 'custom', message })
  }),
  password: z.string().min(1, 'Enter your password'),
})

type SignInValues = z.infer<typeof signInSchema>

/** Left-panel summary of what the platform covers (reference design). */
const FEATURES: ReadonlyArray<{ label: string; icon: IconName }> = [
  { label: 'Field Observations', icon: 'leaf' },
  { label: 'Expert Decisions', icon: 'chart' },
  { label: 'Healthier Tea Estates', icon: 'shield' },
]

const HEADLINE_LINES = [['Tea', 'Estate', 'Health'], ['Monitoring']] as const
const HEADLINE_TEXT = HEADLINE_LINES.flat().join(' ')

function LoginHeadline() {
  let letterIndex = 0

  return (
    <h2 id="login-intro-title" className={styles.headline} aria-label={HEADLINE_TEXT}>
      <span className={styles.headlineCopy} aria-hidden="true">
        {HEADLINE_LINES.map((line) => (
          <span key={line[0]} className={styles.headlineLine}>
            {line.map((word, index) => (
              <span key={word}>
                {index > 0 && ' '}
                <span className={word === 'Health' ? styles.highlight : undefined}>
                  {Array.from(word, (letter, position) => (
                    <span key={position} className={styles.animatedLetter} style={{ animationDelay: `${420 + letterIndex++ * 42}ms` }}>
                      {letter}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </span>
        ))}
      </span>
      <span className={styles.phoneHeadlineSpace} aria-hidden="true">
        {HEADLINE_LINES.map((line) => (
          <span key={line[0]} className={styles.headlineLine}>
            {Array.from(line.join(' '), (letter, index) => (
              <span key={index}>{letter === ' ' ? '\u00A0' : letter}</span>
            ))}
          </span>
        ))}
      </span>
    </h2>
  )
}

/** AUTH-01 Login: Company User ID and password. */
export function LoginPage({ signIn, signInReporting, rememberedUserId }: {
  signIn: AuthPort['signIn']
  signInReporting?: (credentials: SignInCredentials) => Promise<void>
  rememberedUserId?: RememberedUserIdPort
}) {
  const { session, setSession } = useSession()
  const { clear, update } = useAuthFlow()
  const navigate = useNavigate()
  const { search, state } = useLocation()
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [authorizationRequired, setAuthorizationRequired] = useState(false)
  const [enrollmentAuthorization, setEnrollmentAuthorization] = useState('')
  const [storedUserId] = useState(() => rememberedUserId?.load() ?? null)
  const [remember, setRemember] = useState(storedUserId !== null)
  const outcome = (state as AuthOutcomeState | null)?.outcome
  useEffect(() => { clear() }, [clear])
  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { userId: storedUserId ?? '', password: '' },
  })
  const busy = signInForm.formState.isSubmitting

  const onSignIn = signInForm.handleSubmit(async (values) => {
    setFailure(null)
    const grant = authorizationRequired ? enrollmentAuthorization.trim() : undefined
    setEnrollmentAuthorization('')
    try {
      if (signInReporting) await signInReporting(values)
      else {
        const result = await signIn({ ...values, enrollmentAuthorization: grant })
        const next = new URLSearchParams(search).get('next')
        if (result.status === 'mfa_required') {
          setAuthorizationRequired(false)
          update({ mfa: { challenge: result.challenge, next }, enrollment: null })
          await navigate('/login/verify')
          return
        }
        if (result.status === 'mfa_enrollment_required') {
          setAuthorizationRequired(false)
          update({ enrollment: { enrollment: result.enrollment, next }, mfa: null })
          await navigate('/login/mfa-setup')
          return
        }
        setAuthorizationRequired(false)
        if (remember) rememberedUserId?.save(normaliseCompanyUserId(values.userId))
        else rememberedUserId?.clear()
        setSession(result.session)
      }
    } catch (error) {
      if (
        isAppError(error) &&
        error.code === 'MFA_ENROLLMENT_AUTHORIZATION_REQUIRED'
      ) {
        setAuthorizationRequired(true)
        setFailure({
          tone: 'warning',
          title: 'Administrator enrollment authorization required',
          message: 'Enter the one-time authorization sent to your verified company email.',
          restart: false,
        })
        return
      }
      setAuthorizationRequired(false)
      signInForm.resetField('password')
      const userIdMessage = fieldErrorsOf(error).userId
      if (userIdMessage) {
        signInForm.setError('userId', { message: userIdMessage }, { shouldFocus: true })
      } else {
        setFailure(describeAuthFailure(error, 'Sign-in'))
      }
    }
  })

  if (session && !signInReporting) {
    const next = new URLSearchParams(search).get('next')
    return <Navigate to={signInDestination(next)} replace />
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.brandBar}>
          <img src={logoMark} alt="" width={56} height={56} className={styles.brandMark} />
          <span className={styles.wordmark}>
            <span className={styles.wordmarkName}>
              Tea<span className={styles.wordmarkLeaf}>Leaf</span>
            </span>
            <span className={styles.wordmarkSub}>Field Scout</span>
          </span>
          <span className={styles.tagline}>Estate Intelligence Platform</span>
        </header>

        <section className={styles.intro} aria-labelledby="login-intro-title">
          <LoginHeadline />
          <p className={styles.lead}>
            <span className={styles.leadCopy}>From field observations to expert decisions for healthier and more productive tea estates.</span>
          </p>
          <ul className={styles.features}>
            {FEATURES.map((feature) => (
              <li key={feature.label} className={styles.feature}>
                <span className={styles.featureIcon}>
                  <Icon name={feature.icon} size={22} />
                </span>
                {feature.label}
              </li>
            ))}
          </ul>
        </section>

        <div className={styles.card}>
          <div className={styles.heading}>
            <h1 className={styles.title}>Welcome Back</h1>
            <p className={styles.subtitle}>Log in to continue to TeaLeaf Field Scout</p>
          </div>

          {outcome === 'password_reset' && !failure && (
            <Banner tone="success">Your password was updated. Log in with your new password.</Banner>
          )}
          {outcome === 'mfa_enrolled' && !failure && (
            <Banner tone="success">Two-factor authentication is set up. Log in to continue.</Banner>
          )}
          {outcome === 'activated' && !failure && (
            <Banner tone="success">Your account is active. Log in with your User ID and new password.</Banner>
          )}
          {failure && <Banner tone={failure.tone} title={failure.title}>{failure.message}</Banner>}

          <form className={styles.form} onSubmit={onSignIn} noValidate aria-label="Log in">
            <TextField
              label="Company User ID"
              appearance="auth"
              icon="idCard"
              placeholder="Enter your User ID"
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              aria-required
              error={signInForm.formState.errors.userId?.message}
              {...signInForm.register('userId')}
            />
            <PasswordField
              label="Password"
              appearance="auth"
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-required
              error={signInForm.formState.errors.password?.message}
              {...signInForm.register('password')}
            />
            {authorizationRequired && (
              <>
                <PasswordField
                  label="Administrator enrollment authorization"
                  appearance="auth"
                  placeholder="Enter your one-time authorization"
                  autoComplete="off"
                  maxLength={43}
                  aria-required
                  value={enrollmentAuthorization}
                  onChange={(event) => setEnrollmentAuthorization(event.target.value)}
                />
                <button
                  type="button"
                  className={styles.textButton}
                  onClick={() => {
                    setEnrollmentAuthorization('')
                    setAuthorizationRequired(false)
                    setFailure(null)
                  }}
                >
                  Cancel Administrator setup
                </button>
              </>
            )}
            <div className={styles.options}>
              <Checkbox
                label="Remember User ID"
                checked={remember}
                disabled={!rememberedUserId}
                onChange={(event) => setRemember(event.target.checked)}
              />
              <Link to="/forgot-password" className={styles.textButton}>
                Forgot password?
              </Link>
            </div>
            <Button type="submit" loading={busy} loadingLabel="Logging in…" className={styles.submit}>
              Log In
              <Icon name="arrowRight" size={18} />
            </Button>
          </form>

          <p className={styles.secure}>
            <span className={styles.secureTitle}>
              <Icon name="shield" size={20} />
              Secure Access
            </span>
            <span className={styles.secureText}>Authorized company personnel only</span>
          </p>
        </div>
      </div>
    </main>
  )
}
