import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/shared/api'
import { DomainRuleError } from '../../domain/rules'
import {
  CaseStatusBadge,
  CatalogStatusBadge,
  SeverityBadge,
} from './badges'
import {
  casesErrorText,
  casesPaths,
  formatCaseDate,
  formatCaseDateTime,
  formatCaseLongDate,
} from './format'

describe('Cases formatting helpers', () => {
  it('builds Cases routes correctly', () => {
    expect(casesPaths.dashboard).toBe('/cases')
    expect(casesPaths.assigned).toBe('/cases/assigned')
    expect(casesPaths.catalog).toBe('/cases/catalog')
    expect(casesPaths.disease('DIS-001')).toBe('/cases/catalog/DIS-001')
    expect(casesPaths.history).toBe('/cases/history')
    expect(casesPaths.assistant).toBe('/cases/assistant')
    expect(casesPaths.assistantDisease('DIS-001')).toBe('/cases/assistant/DIS-001')
    expect(casesPaths.referral('REF-014')).toBe('/cases/referrals/REF-014')
    expect(casesPaths.case('CASE-011')).toBe('/cases/CASE-011')
    expect(casesPaths.evidence('CASE-011')).toBe('/cases/CASE-011/evidence')
    expect(casesPaths.diagnose('CASE-011')).toBe('/cases/CASE-011/diagnose')
    expect(casesPaths.confirmDiagnosis('CASE-011')).toBe('/cases/CASE-011/diagnose/confirm')
  })

  it('encodes route parameters safely', () => {
    expect(casesPaths.case('CASE/011')).toBe('/cases/CASE%2F011')
  })

  it('formats dates using Colombo timezone', () => {
    expect(formatCaseDate('2026-10-15')).toBe('15 Oct 2026')
    expect(formatCaseDate('invalid-date')).toBe('Not recorded')
    expect(formatCaseDateTime('2026-10-15')).toBe('15 Oct 2026')
  })

  it('formats date and time', () => {
    expect(formatCaseDateTime('2026-10-20T03:30:00Z')).toBe('20 Oct 2026 · 09:00')
  })

  it('formats long dates', () => {
    expect(formatCaseLongDate(new Date('2026-10-20T03:30:00Z'))).toBe('Tue 20 Oct 2026')
  })

  it('handles invalid long dates', () => {
    expect(formatCaseLongDate(new Date(Number.NaN))).toBe('Not recorded')
  })

  it('returns AppError messages', () => {
    const error = new AppError('forbidden', 'You cannot access this case.')
    expect(casesErrorText(error)).toBe('You cannot access this case.')
  })

  it('returns DomainRuleError messages', () => {
    const error = new DomainRuleError('INACTIVE_DISEASE', 'Disease DIS-001 is not active.')
    expect(casesErrorText(error)).toBe('Disease DIS-001 is not active.')
  })

  it('returns a fallback for unexpected errors', () => {
    expect(casesErrorText(new Error('Unexpected'))).toBe('Something went wrong. Try again.')
  })
})

describe('Cases status badges', () => {
  it('displays Case status labels', () => {
    render(
      <>
        <CaseStatusBadge status="pending_link" />
        <CaseStatusBadge status="awaiting_diagnosis" />
        <CaseStatusBadge status="diagnosed" />
        <CaseStatusBadge status="closed" />
      </>,
    )

    expect(screen.getByText('Pending case link')).toBeDefined()
    expect(screen.getByText('Awaiting diagnosis')).toBeDefined()
    expect(screen.getByText('Diagnosed')).toBeDefined()
    expect(screen.getByText('Closed')).toBeDefined()
  })

  it('displays severity labels', () => {
    render(
      <>
        <SeverityBadge severity="Low" />
        <SeverityBadge severity="Moderate" />
        <SeverityBadge severity="High" />
        <SeverityBadge severity="Critical" />
      </>,
    )

    expect(screen.getByText('Low')).toBeDefined()
    expect(screen.getByText('Moderate')).toBeDefined()
    expect(screen.getByText('High')).toBeDefined()
    expect(screen.getByText('Critical')).toBeDefined()
  })

  it('displays catalog status labels', () => {
    render(
      <>
        <CatalogStatusBadge status="active" />
        <CatalogStatusBadge status="draft" />
        <CatalogStatusBadge status="inactive" />
      </>,
    )

    expect(screen.getByText('Active')).toBeDefined()
    expect(screen.getByText('Draft')).toBeDefined()
    expect(screen.getByText('Inactive')).toBeDefined()
  })
})
