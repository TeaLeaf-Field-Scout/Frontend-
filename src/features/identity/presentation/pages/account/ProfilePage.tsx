import {AlertFeed} from '../admin/LivePanels'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LiveManagement } from '../../../infrastructure/liveManagement'
import { DISPLAY_TIME_ZONE, formatDate } from '@/shared/utilities/format'
import { usePersonalProfile, usePersonalHistory } from '../../services/queries'
import type { SelfProfile } from '../../../infrastructure/liveManagement'
import { useEffect, useRef, useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  Avatar,
  Badge,
  DataTable,
  KpiCard,
  Pagination,
  Banner,
  Button,
  Card,
  DescriptionList,
  PageHeader,
  PasswordField,
  SelectField,
  TextField,
  Toggle,
  usePageBreadcrumbs,
  useToast,
} from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import type { NotificationPreferenceKey, Profile } from '../../../domain/models'
import { MIN_PASSWORD_LENGTH, validatePasswordChange, type PasswordChangeDraft } from '../../../domain/rules'
import { QueryBoundary, RoleBadge } from '../../components/common'
import { errorMessage, fieldErrorsOf, scopeLabel, useRelativeTime } from '../../components/helpers'
import { useChangePassword, useProfile, useSetNotificationPreference, useUpdateProfile } from '../../services/queries'
import { useCurrentSession, useSession } from '../../session/sessionContext'
import styles from '../../components/identity.module.css'
import profileStyles from './ProfilePage.module.css'
import type { ProfileSectionState } from './profileSection'

const NOTIFICATIONS: ReadonlyArray<{ key: NotificationPreferenceKey; label: string; description: string }> = [
  {
    key: 'reviewEscalations',
    label: 'Review escalations',
    description: 'Notify when a review needs administrator attention',
  },
  { key: 'deviceSessionAlerts', label: 'Device session alerts', description: 'Notify when a device session is revoked' },
  { key: 'weeklySummary', label: 'Weekly summary email', description: 'Digest of administrative changes' },
]

/** ID-14 My Profile (Figma 17:934). Every web role can open it. */
import { LiveSessions } from '../admin/LiveManagement'
import { useIdentityServices } from '../../services/identityServices'

export function ProfilePage() {
  const { live } = useIdentityServices()
  usePageBreadcrumbs([{ label: 'Account' }, { label: 'My Profile' }])
  const session = useCurrentSession()
  const { signOut } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const personal = usePersonalProfile()
  const query = useProfile(session.user.id)
  const location = useLocation()
  // A new request each time the link is followed, even when My Profile is already open.
  const securityRequest = (location.state as ProfileSectionState | null)?.section === 'security' ? location.key : null
  const [signingOut, setSigningOut] = useState(false)

  async function onSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      toast.show({ tone: 'error', title: 'Signed out locally. Server session revocation could not be confirmed.' })
    }
    navigate('/login', { replace: true })
  }

  return (
    <div className={styles.workspace}>
      <PageHeader
        title="My Profile"
        subtitle={live ? undefined : 'Manage your personal details, security and notifications'}
        actions={
          <Button
            variant="secondary"
            icon="logout"
            onClick={() => void onSignOut()}
            loading={signingOut}
            loadingLabel="Signing out…"
          >
            Sign out
          </Button>
        }
      />
      {live ? (
        <>
          <QueryBoundary query={personal}>
            {(self) => <ProfileView key={session.user.id + session.signedInAt} profile={self} securityRequest={securityRequest} />}
          </QueryBoundary>
          {personal.isError && <SecurityCard userId={session.user.id} focusRequest={securityRequest} />}
        </>
      ) : (
        <QueryBoundary query={query}>
          {(profile) => <ProfileView profile={profile} securityRequest={securityRequest} />}
        </QueryBoundary>
      )}
    </div>
  )
}

function ProfileView({ profile, securityRequest }: { profile: Profile | SelfProfile; securityRequest: string | null }) {
  const session = useCurrentSession()
  const { live } = useIdentityServices()
  const api = 'companyUserId' in profile
  const relative = useRelativeTime()
  const [showActivity, setShowActivity] = useState(false)
  if (api) {
    if (!live) return null
    const securityCenter = profile.role === 'ADMINISTRATOR' && profile.permissions.includes('identity.users.manage')
    const assignments = [...new Set(profile.scopes.map(pair => pair.estateCode + ' / ' + pair.divisionCode))]
    return (
      <div className={styles.sideFirst}>
        <Card className={styles.accountSection}>
          <div className={styles.profileCard}>
            <Avatar name={profile.fullName} size={60} />
            <h2 className={styles.profileName}>{profile.fullName}</h2>
            <RoleBadge role={profile.role} />
          </div>
          <hr className={styles.divider} />
          <DescriptionList items={[
            { label: 'Company User ID', value: profile.companyUserId },
            { label: 'Registered email', value: profile.email ?? 'Unavailable' },
          ]} />
          {profile.role !== 'ADMINISTRATOR' && assignments.length > 0 && (
            <DescriptionList items={[{ label: 'Estate / division', value: assignments.join(', ') }]} />
          )}
          {securityCenter && <Link className={styles.link} to="/admin/security">Security Center</Link>}
        </Card>
        <div className={styles.stack}>
          <PersonalEditor live={live} />
          <Card title="Account settings" className={styles.profileSettings}>
            <details>
              <summary>Change email address</summary>
              <EmailChange live={live} />
            </details>
            <details>
              <summary>Change password</summary>
              <SecurityCard userId={session.user.id} focusRequest={securityRequest} />
            </details>
          </Card>
          {/* Optional delivery preferences remain deferred until delivery is connected. */}
          {/* Roles without the administration route retain personal security controls on demand. */}
          {!securityCenter && (
            <details className={styles.personalSecurity} onToggle={event => setShowActivity(event.currentTarget.open)}>
              <summary>Sign-ins, alerts and sessions</summary>
              {showActivity && <div className={styles.stack}>
                <PersonalActivity live={live} loginsOnly />
                <AlertFeed live={live} />
                <LiveSessions live={live} />
              </div>}
            </details>
          )}
        </div>
      </div>
    )
  }
  const user = profile.user
  return (
    <div className={styles.sideFirst}>
      <Card>
        <div className={styles.profileCard}>
          <Avatar name={user.fullName} size={96} />
          <h2 className={styles.profileName}>{user.fullName}</h2>
          <div className={styles.badgeRow}>
            <RoleBadge role={user.role} />
          </div>
          <span className={styles.muted}>{user.email}</span>
          <hr className={styles.divider} />
          <div className={styles.fullWidth}>
            <DescriptionList
              items={[
                { label: 'User ID', value: profile.user.id },
                { label: 'Scope', value: scopeLabel(user) },
                { label: 'Last sign-in', value: relative(user.lastSignInAt) },
              ]}
            />
          </div>
        </div>
      </Card>
      <div className={styles.stack}>
        <PersonalInformation profile={profile} />
        <SecurityCard userId={session.user.id} focusRequest={securityRequest} />
        <NotificationsCard profile={profile} />
      </div>
    </div>
  )
}

interface PersonalValues {
  fullName: string
  language: Profile['language']
}

function PersonalInformation({ profile }: { profile: Profile }) {
  const { user } = profile
  const toast = useToast()
  const { updateUser } = useSession()
  const update = useUpdateProfile(user.id)
  const [failure, setFailure] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<PersonalValues>({
    defaultValues: { fullName: user.fullName, language: profile.language },
  })

  const onSubmit = handleSubmit((values) => {
    setFailure(null)
    update.mutate(values, {
      onSuccess: (saved) => {
        reset({ fullName: saved.user.fullName, language: saved.language })
        updateUser({ fullName: saved.user.fullName })
        toast.show({ tone: 'success', title: 'Personal details saved' })
      },
      onError: setFailure,
    })
  })

  return (
    <Card title="Personal information">
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        {failure !== null && (
          <Banner tone="error" title="Your details were not saved">
            {errorMessage(failure)}
          </Banner>
        )}
        <div className={styles.formGrid}>
          <TextField
            label="Full name"
            required
            autoComplete="name"
            error={errors.fullName?.message}
            {...register('fullName', { validate: (value) => (value.trim() ? true : 'Full name is required') })}
          />
          <TextField
            label="Email"
            value={user.email}
            readOnly
            hint="Your administrator manages your email address."
            className={profileStyles.readOnly}
          />
          <TextField label="Role" value={ROLE_LABELS[user.role]} readOnly className={profileStyles.readOnly} />
          <SelectField label="Language" options={[{ value: 'en', label: 'English' }]} {...register('language')} />
        </div>
        <div className={styles.formActions}>
          <Button type="submit" disabled={!isDirty} loading={update.isPending} loadingLabel="Saving…">
            Save details
          </Button>
        </div>
      </form>
    </Card>
  )
}

const passwordResolver: Resolver<PasswordChangeDraft> = (values) => {
  const errors = Object.entries(validatePasswordChange(values)).filter(([, message]) => message)
  if (errors.length === 0) return { values, errors: {} }
  return {
    values: {},
    errors: Object.fromEntries(errors.map(([field, message]) => [field, { type: 'validation', message }])),
  }
}

function SecurityCard({ userId, focusRequest }: { userId: string; focusRequest: string | null }) {
  const sectionRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!focusRequest || !sectionRef.current) return
    const settings = sectionRef.current.closest('details')
    if (settings) settings.open = true
    sectionRef.current.scrollIntoView?.({ block: 'start' })
    sectionRef.current.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  }, [focusRequest])
  const change = useChangePassword(userId)
  const { session, expire } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [result, setResult] = useState<{ ok: true } | { ok: false; error: unknown } | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PasswordChangeDraft>({
    resolver: passwordResolver,
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit((values) => {
    setResult(null)
    change.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      {
        onSuccess: () => {
          reset()
          if (session?.source === 'api') {
            expire()
            toast.show({ tone: 'success', title: 'Password changed. Sign in again.' })
            navigate('/login', { replace: true })
            return
          }
          setResult({ ok: true })
        },
        onError: (error) => {
          const fields = fieldErrorsOf(error)
          if (fields.currentPassword) setError('currentPassword', { type: 'server', message: fields.currentPassword })
          else setResult({ ok: false, error })
        },
      },
    )
  })

  return (
    <div ref={sectionRef} className={profileStyles.sectionAnchor}>
      <Card title={session?.source === 'api' ? undefined : 'Security'}>
        <form className={styles.form} onSubmit={onSubmit} noValidate aria-label="Change password">
          <div className={styles.formGrid}>
            <PasswordField
              label="Current password"
              autoComplete="current-password"
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
            <span aria-hidden="true" />
            <PasswordField
              label="New password"
              placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <PasswordField
              label="Confirm password"
              placeholder="Repeat new password"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
          </div>
          {result?.ok && (
            <p className={profileStyles.success} role="status">
              Password updated. Use the new password the next time you sign in.
            </p>
          )}
          {result && !result.ok && (
            <Banner tone="error" title="Your password was not changed">
              {errorMessage(result.error)}
            </Banner>
          )}
          <div className={styles.formActions}>
            <Button type="submit" icon="lock" loading={change.isPending} loadingLabel="Updating…">
              Update password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

function NotificationsCard({ profile }: { profile: Profile }) {
  const toast = useToast()
  const setPreference = useSetNotificationPreference(profile.user.id)
  const [pendingKey, setPendingKey] = useState<NotificationPreferenceKey | null>(null)

  function onToggle(key: NotificationPreferenceKey, enabled: boolean) {
    setPendingKey(key)
    setPreference.mutate(
      { key, enabled },
      {
        onSuccess: () => toast.show({ tone: 'success', title: 'Notification preference saved' }),
        onError: (error) => toast.show({ tone: 'error', title: 'Preference not saved', message: errorMessage(error) }),
        onSettled: () => setPendingKey(null),
      },
    )
  }

  return (
    <Card title="Notifications">
      <ul className={profileStyles.toggles}>
        {NOTIFICATIONS.map((item) => (
          <li key={item.key}>
            <Toggle
              label={item.label}
              description={item.description}
              checked={profile.notificationPreferences[item.key]}
              disabled={pendingKey !== null}
              onChange={(event) => onToggle(item.key, event.target.checked)}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function PersonalEditor({ live }: { live: LiveManagement }) {
  const client = useQueryClient()
  const { updateUser } = useSession()
  const { user, signedInAt } = useCurrentSession()
  const [changed, setChanged] = useState<number | null>(null)
  const editKey = ['identity', 'personal-edit', user.id, signedInAt]
  const info = useQuery({ queryKey: editKey, queryFn: live.personal, retry: false })
  const edit = useMutation({
    mutationFn: live.edit,
    onSuccess: async (saved) => {
      setChanged(null)
      updateUser({ fullName: saved.fullName })
      client.setQueryData(editKey, saved)
      await client.invalidateQueries({ queryKey: ['identity', 'self', user.id, signedInAt] })
    },
  })
  if (!info.data) return <p role="status">{info.isError ? 'Profile editing unavailable' : 'Loading profile editor...'}</p>
  const current = info.data
  return (
    <Card title="Personal information" className={styles.accountSection}>
      <form
        className={styles.form}
        key={current.version}
        onChange={(event) => {
          const fields = new FormData(event.currentTarget)
          const dirty = String(fields.get('fullName')).trim() !== current.fullName ||
            String(fields.get('phone')).replace(/[\s()-]/g, '') !== (current.phone ?? '') ||
            fields.get('preferredLanguage') !== (current.preferredLanguage ?? '')
          setChanged(dirty ? current.version : null)
          if (edit.isSuccess || edit.isError) edit.reset()
        }}
        onSubmit={(event) => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          if (edit.isPending || changed !== current.version) return
          const language = values.get('preferredLanguage')
          if (language !== 'en' && language !== 'si' && language !== 'ta') return
          edit.mutate({
            version: current.version,
            fullName: String(values.get('fullName')).trim(),
            preferredLanguage: language,
            phone: String(values.get('phone')).replace(/[\s()-]/g, '') || null,
          })
        }}
      >
        <TextField label="Full name" name="fullName" required maxLength={150} defaultValue={current.fullName} />
        <div className={styles.formGrid}>
        <TextField
          label="Phone"
          name="phone"
          defaultValue={current.phone ?? ''}
          hint="Sri Lankan phone including 0 or +94"
        />
        <SelectField
          label="Preferred language"
          name="preferredLanguage"
          required
          defaultValue={current.preferredLanguage ?? ''}
          options={[
            { value: '', label: 'Choose a language' },
            { value: 'en', label: 'English' },
            { value: 'si', label: 'Sinhala' },
            { value: 'ta', label: 'Tamil' },
          ]}
        />
        </div>
        <Button type="submit" disabled={changed !== current.version || edit.isPending} loading={edit.isPending}>
          Save details
        </Button>
        {edit.isSuccess && <p role="status">Profile updated</p>}
        {edit.isError && <p role="alert">Unable to save. Verify the fields and reload the profile.</p>}
      </form>
    </Card>
  )
}

const signInClock = new Intl.DateTimeFormat('en-US', {
  timeZone: DISPLAY_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
})

function signInTimestamp(item?: { signedInAt: string } | { occurredAt: string }) {
  if (!item || !('signedInAt' in item) || !Number.isFinite(Date.parse(item.signedInAt))) return null
  const iso = item.signedInAt
  return { iso, date: formatDate(iso), time: signInClock.format(new Date(iso)) }
}

export function PersonalActivity({ live, loginsOnly = false }: { live: LiveManagement; loginsOnly?: boolean }) {
  const { user, signedInAt } = useCurrentSession()
  const prefsKey = ['identity', 'preferences', user.id, signedInAt]
  const [page, setPage] = useState(1)
  const client = useQueryClient()
  const prefs = useQuery({ queryKey: prefsKey, enabled: !loginsOnly, queryFn: live.preferences, retry: false })
  const save = useMutation({
    mutationFn: live.savePreferences,
    onSuccess: (value) => client.setQueryData(prefsKey, value),
  })
  const events = usePersonalHistory(page, false, loginsOnly)
  // Page one is the only authoritative source for the latest sign-in.
  const first = usePersonalHistory(1, false, loginsOnly && page > 1)
  if (loginsOnly) {
    const summary = page === 1 ? events : first
    const latest = signInTimestamp(summary.data?.items[0])
    const total = events.data?.total ?? summary.data?.total
    const rows = events.data?.items.map((item, index) => ({ index, stamp: signInTimestamp(item) })) ?? []
    const placeholder = summary.isPending ? 'Loading...' : 'Unavailable'
    return (
      <Card title="Login History" className={styles.loginHistory}>
        <p className={styles.muted}>Review successful sign-ins to your account.</p>
        <div className={styles.securitySections}>
          <KpiCard label="Total recorded sign-ins" icon="history" tone="info" value={total ?? placeholder} />
          <KpiCard label="Latest successful sign-in" icon="lock" tone="success"
            value={latest ? <time dateTime={latest.iso}>{latest.date} {latest.time}</time> : total === 0 ? 'None recorded' : placeholder} />
        </div>
        <p className={styles.caption}>Sri Lanka time (UTC+05:30)</p>
        {events.isError ? (
          <div role="alert">History unavailable. <Button onClick={() => void events.refetch()}>Retry history</Button></div>
        ) : events.isPending ? (
          <p role="status">Loading history...</p>
        ) : (
          <DataTable
            caption="Successful sign-in history"
            rows={rows}
            rowKey={row => String(row.index)}
            empty={<p role="status">No successful sign-ins recorded.</p>}
            columns={[
              { id: 'date', header: 'Date', cell: ({ stamp }) => stamp
                ? <time dateTime={stamp.iso}>{stamp.date}</time> : 'Unavailable' },
              { id: 'time', header: 'Time', cell: ({ stamp }) => stamp?.time ?? 'Unavailable' },
              { id: 'status', header: 'Status', cell: () => <Badge tone="success" dot={false}>Successful</Badge> },
            ]}
          />
        )}
        {events.isSuccess && events.data.total > 0 && (
          <Pagination page={page} pageSize={10} total={events.data.total} onPageChange={setPage} itemLabel="sign-ins" />
        )}
        {page > 1 && events.isError && <Button variant="secondary" onClick={() => setPage(1)}>Back to first page</Button>}
      </Card>
    )
  }

  const p = prefs.data
  return (
    <>
      <Card title="Notifications">
        {p ? (
          <ul className={profileStyles.toggles}>
            {NOTIFICATIONS.filter((item) => user.role === 'ADMINISTRATOR' || item.key === 'deviceSessionAlerts').map(
              (item) => (
                <li key={item.key}>
                  <Toggle
                    label={item.label}
                    description={item.description}
                    checked={p[item.key]}
                    disabled={save.isPending}
                    onChange={(e) => save.mutate({ ...p, [item.key]: e.target.checked })}
                  />
                </li>
              ),
            )}
          </ul>
        ) : (
          <p>{prefs.isError ? 'Preferences unavailable' : 'Loading preferences...'}</p>
        )}
        {save.isError && <p role="alert">Preference not saved. Reload and try again.</p>}
      </Card>
    </>
  )
}

function EmailChange({ live }: { live: LiveManagement }) {
  const [verify, setVerify] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const { signOut } = useSession()
  const navigate = useNavigate()
  return (
    <div>
      <form
        key={String(verify)}
        className={styles.form}
        onSubmit={async (event) => {
          event.preventDefault()
          if (busy) return
          const form = event.currentTarget
          const data = new FormData(form)
          setBusy(true)
          setError(false)
          try {
            if (!verify) {
              await live.requestEmail(String(data.get('email')), String(data.get('password')))
              form.reset()
              setVerify(true)
            } else {
              await live.confirmEmail(String(data.get('currentProof')), String(data.get('proposedProof')))
              form.reset()
              try {
                await signOut()
              } catch {
                /* Sessions were revoked by confirmation. */
              }
              navigate('/login', { replace: true })
            }
          } catch {
            setError(true)
          } finally {
            setBusy(false)
          }
        }}
      >
        {verify ? (
          <>
            <p>
              Enter the separate proofs sent to both addresses within ten minutes. Confirmation signs you out on all devices.
            </p>
            <PasswordField label="Proof from current email" name="currentProof" autoComplete="off" required maxLength={43} />
            <PasswordField label="Proof from new email" name="proposedProof" autoComplete="off" required maxLength={43} />
          </>
        ) : (
          <>
            <TextField label="New email address" type="email" name="email" autoComplete="email" maxLength={254} required />
            <PasswordField
              label="Current password for email change"
              name="password"
              autoComplete="current-password"
              required
            />
          </>
        )}
        {error && <p role="alert">Unable to change your email. Check your details or request fresh proofs.</p>}
        <Button loading={busy} type="submit">
          {verify ? 'Confirm email change' : 'Send verification proofs'}
        </Button>
        {verify && (
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setVerify(false)
              setError(false)
            }}
          >
            Start again
          </Button>
        )}
      </form>
    </div>
  )
}
