import { isAppError } from '@/shared/api'
import type { Referral } from '../../domain/models'

const TZ = 'Asia/Colombo'
const hasTime = (iso: string) => iso.includes('T')
const instant = (iso: string) => new Date(hasTime(iso) ? iso : `${iso}T12:00:00+05:30`)

export function formatQuarantineDate(value: string) {
  return Number.isFinite(instant(value).getTime()) ? formatDateTime(value) : 'Not recorded'
}

export const notRecorded = 'Not recorded'

export function recordedLocationLabel({ id, name }: { id: string; name: unknown }) {
  return typeof name === 'string' && name.trim() ? `${name} (${id})` : id
}

const recordedDatePattern = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:?\d{2}))?$/

export function validatedRecordedDate(value: unknown) {
  if (typeof value !== 'string') return undefined
  const match = recordedDatePattern.exec(value)
  if (!match || match[0] !== value) return undefined

  // Validate the recorded calendar day before applying the timestamp's offset.
  // Date can roll impossible calendar days into the following month.
  const day = match[1]
  const calendar = new Date(`${day}T00:00:00Z`)
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day
    || !Number.isFinite(instant(value).getTime())) return undefined

  return { day, label: formatDateTime(value) }
}

const operationalCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, calendar: 'gregory', year: 'numeric', month: '2-digit', day: '2-digit', era: 'short',
})

export function recordedOperationalDate(value: string) {
  const recorded = validatedRecordedDate(value)
  if (!recorded) return undefined
  if (!hasTime(value)) return { label: recorded.label, day: Number(recorded.day.replaceAll('-', '')), time: null, fraction: '' }

  const date = instant(value)
  const parts = operationalCalendar.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value
  const year = part('era') === 'BC' ? 1 - Number(part('year')) : Number(part('year'))
  const day = year * 10000 + Number(part('month')) * 100 + Number(part('day'))
  const fraction = /\.(\d+)/.exec(value)?.[1].replace(/0+$/, '') ?? ''
  return { label: recorded.label, day, time: date.getTime(), fraction }
}

export function compareOperationalDates(a: ReturnType<typeof recordedOperationalDate>, b: ReturnType<typeof recordedOperationalDate>) {
  if (!a || !b) return Number(Boolean(b)) - Number(Boolean(a))
  // On the same Colombo day, put known instants before date-only records, whose time is unknown.
  if (a.time === null || b.time === null) return b.day - a.day || Number(b.time !== null) - Number(a.time !== null)
  // Date stores milliseconds; retain the recorded fraction for greater precision within that millisecond.
  return b.time - a.time || (b.fraction > a.fraction ? 1 : b.fraction < a.fraction ? -1 : 0)
}

export function recordedReferralDate(value: string | null, format = formatDateTime) {
  return typeof value === 'string' && Number.isFinite(instant(value).getTime()) ? format(value) : notRecorded
}

export function linkedCaseId(referral: Referral) {
  return referral.linkStatus === 'linked' && typeof referral.caseId === 'string' ? referral.caseId.trim() || null : null
}

/** "15 Oct 2026". Date-only fixture values never gain an invented time. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ }).format(instant(iso))
}

/** "20 Oct 2026 · 09:00", or just the date when no time is recorded. */
export function formatDateTime(iso: string): string {
  if (!hasTime(iso)) return formatDate(iso)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).format(instant(iso))
  return `${formatDate(iso)} · ${time}`
}

/** "15 Oct" (REV-03 history, REV-01 attention). */
export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: TZ }).format(instant(iso))
}

/** "Wed 21 Oct 2026" (REV-01 subtitle). */
export function formatLongDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}`
}

export function errorText(error: unknown): string {
  return isAppError(error) ? error.message : 'Something went wrong. Try again.'
}

export function isConflict(error: unknown): boolean {
  return isAppError(error) && error.kind === 'conflict'
}

export const reviewPaths = {
  dashboard: '/reviews/dashboard',
  queue: '/review/queue',
  observation: (id: string) => `/review/observations/${encodeURIComponent(id)}`,
  versions: (id: string) => `/review/observations/${encodeURIComponent(id)}/compare`,
  decision: (id: string, kind: 'verify' | 'flag' | 'request-correction' | 'refer') => `/review/observations/${encodeURIComponent(id)}/${kind}`,
  corrections: '/review/corrections',
  correction: (id: string) => `/review/corrections/${encodeURIComponent(id)}`,
  compare: (id: string) => `/review/corrections/${encodeURIComponent(id)}/compare`,
  approve: (id: string) => `/review/corrections/${encodeURIComponent(id)}/approve`,
  reject: (id: string) => `/review/corrections/${encodeURIComponent(id)}/reject`,
  referrals: '/review/referrals',
  quarantine: '/review/quarantine',
  /** Form that starts a division quarantine. */
  divisionQuarantineNew: '/review/quarantine/divisions/new',
  divisionQuarantine: (id: string) => `/review/quarantine/divisions/${encodeURIComponent(id)}`,
  /** Opens the existing assignment form on the Quarantine Assignment template for this quarantine. */
  quarantineAssignment: (id: string) => `/assignments/new?quarantine=${encodeURIComponent(id)}`,
  quarantineItem: (id: string) => `/review/quarantine/${encodeURIComponent(id)}`,
  history: '/review/history',
  evidence: (id: string) => `/observations/${encodeURIComponent(id)}/evidence?from=review`,
  assignments: '/assignments',
}
