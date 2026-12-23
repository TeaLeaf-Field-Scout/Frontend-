import { isAppError } from '@/shared/api'
import { DomainRuleError } from '../../domain/rules'

const DATE_LOCALE = 'en-GB'
const TIME_ZONE = 'Asia/Colombo'
const DEFAULT_TIME_SUFFIX = 'T12:00:00+05:30'
const NOT_RECORDED = 'Not recorded'
const DEFAULT_ERROR_MESSAGE = 'Something went wrong. Try again.'
const CASES_BASE_PATH = '/cases'

function parseCaseDate(value: string): Date {
  return new Date(/T/i.test(value) ? value : `${value}${DEFAULT_TIME_SUFFIX}`)
}

function isValidDate(date: Date): boolean {
  return Number.isFinite(date.getTime())
}

/** Formats an ISO date or date-time string as `DD Mon YYYY` in Asia/Colombo time. */
export function formatCaseDate(value: string): string {
  const date = parseCaseDate(value)
  if (!isValidDate(date)) return NOT_RECORDED

  return new Intl.DateTimeFormat(DATE_LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).format(date)
}

/** Formats an ISO date-time string with 24-hour time; falls back to date-only when no time is present. */
export function formatCaseDateTime(value: string): string {
  const date = parseCaseDate(value)
  if (!isValidDate(date)) return NOT_RECORDED

  const formattedDate = formatCaseDate(value)
  if (!/T/i.test(value)) return formattedDate

  const time = new Intl.DateTimeFormat(DATE_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: TIME_ZONE,
  }).format(date)

  return `${formattedDate} · ${time}`
}

/** Formats a `Date` instance as a readable weekday date (e.g., `Tue 20 Oct 2026`). */
export function formatCaseLongDate(date: Date): string {
  if (!isValidDate(date)) return NOT_RECORDED

  const parts = new Intl.DateTimeFormat(DATE_LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).formatToParts(date)

  const getPart = (type: string) => parts.find((part) => part.type === type)?.value ?? ''

  return `${getPart('weekday')} ${getPart('day')} ${getPart('month')} ${getPart('year')}`
}

/** Extracts a safe, user-facing message from domain rule and API errors. */
export function casesErrorText(error: unknown): string {
  if (error instanceof DomainRuleError) return error.message
  if (isAppError(error)) return error.message
  return DEFAULT_ERROR_MESSAGE
}

/** Centralized route path builders for the Cases module with URL-safe parameter encoding. */
export const casesPaths = {
  dashboard: CASES_BASE_PATH,
  assigned: `${CASES_BASE_PATH}/assigned`,
  catalog: `${CASES_BASE_PATH}/catalog`,
  disease: (diseaseId: string) => `${CASES_BASE_PATH}/catalog/${encodeURIComponent(diseaseId)}`,
  history: `${CASES_BASE_PATH}/history`,
  assistant: `${CASES_BASE_PATH}/assistant`,
  assistantDisease: (diseaseId: string) => `${CASES_BASE_PATH}/assistant/${encodeURIComponent(diseaseId)}`,
  referrals: `${CASES_BASE_PATH}/referrals`,
  referral: (referralId: string) => `${CASES_BASE_PATH}/referrals/${encodeURIComponent(referralId)}`,
  case: (caseId: string) => `${CASES_BASE_PATH}/${encodeURIComponent(caseId)}`,
  evidence: (caseId: string) => `${CASES_BASE_PATH}/${encodeURIComponent(caseId)}/evidence`,
  diagnose: (caseId: string) => `${CASES_BASE_PATH}/${encodeURIComponent(caseId)}/diagnose`,
  confirmDiagnosis: (caseId: string) => `${CASES_BASE_PATH}/${encodeURIComponent(caseId)}/diagnose/confirm`,
} as const
