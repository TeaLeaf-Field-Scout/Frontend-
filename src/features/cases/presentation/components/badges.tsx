import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { isAppError } from '@/shared/api'
import {
  Badge,
  Card,
  ErrorState,
  Skeleton,
  type BadgeTone,
} from '@/shared/components'
import type {
  CaseStatus,
  CatalogDiseaseStatus,
  DiagnosisSeverity,
} from '../../domain/models'

type CaseBadgeStatus = CaseStatus | 'pending_link'

const LOADING_SKELETON_HEIGHT = 260

const CASE_STATUS_LABEL: Record<CaseBadgeStatus, string> = {
  pending_link: 'Pending case link',
  awaiting_diagnosis: 'Awaiting diagnosis',
  diagnosed: 'Diagnosed',
  closed: 'Closed',
}

const CASE_STATUS_TONE: Record<CaseBadgeStatus, BadgeTone> = {
  pending_link: 'warning',
  awaiting_diagnosis: 'warning',
  diagnosed: 'success',
  closed: 'neutral',
}

/** Shows the current workflow status of a Case or pending referral. */
export function CaseStatusBadge({ status }: { status: CaseBadgeStatus }) {
  return <Badge tone={CASE_STATUS_TONE[status]}>{CASE_STATUS_LABEL[status]}</Badge>
}

const SEVERITY_TONE: Record<DiagnosisSeverity, BadgeTone> = {
  Low: 'success',
  Moderate: 'info',
  High: 'warning',
  Critical: 'danger',
}

/** Displays the clinical diagnosis severity level. */
export function SeverityBadge({ severity }: { severity: DiagnosisSeverity }) {
  return <Badge tone={SEVERITY_TONE[severity]}>{severity}</Badge>
}

const CATALOG_STATUS_LABEL: Record<CatalogDiseaseStatus, string> = {
  active: 'Active',
  draft: 'Draft',
  inactive: 'Inactive',
}

const CATALOG_STATUS_TONE: Record<CatalogDiseaseStatus, BadgeTone> = {
  active: 'success',
  draft: 'warning',
  inactive: 'neutral',
}

/** Displays the publication status of a Disease Catalog entry. */
export function CatalogStatusBadge({ status }: { status: CatalogDiseaseStatus }) {
  return <Badge tone={CATALOG_STATUS_TONE[status]}>{CATALOG_STATUS_LABEL[status]}</Badge>
}

/**
 * Shared loading and error boundary for Cases queries.
 * Suppresses retries for non-recoverable access/not-found errors.
 */
export function CasesQueryBoundary<T>({
  query,
  label,
  children,
}: {
  query: UseQueryResult<T>
  label: string
  children: (data: T) => ReactNode
}) {
  if (query.isPending) {
    return (
      <Card aria-busy="true" aria-label={`Loading ${label}`}>
        <Skeleton height={LOADING_SKELETON_HEIGHT} />
      </Card>
    )
  }

  if (query.isError) {
    const nonRetryableAccessError =
      isAppError(query.error) &&
      (query.error.kind === 'forbidden' || query.error.kind === 'not_found')

    return (
      <ErrorState
        error={query.error}
        onRetry={nonRetryableAccessError ? undefined : () => void query.refetch()}
      />
    )
  }

  return <>{children(query.data)}</>
}
