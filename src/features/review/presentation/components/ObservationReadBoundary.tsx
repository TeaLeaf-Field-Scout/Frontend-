import type { ReactNode } from 'react'
import { ErrorState } from '@/shared/components'
import { AppError } from '@/shared/api'
import type { ObservationReview } from '../../domain/models'
import { useObservationReview } from '../services/queries'
import { QueryBoundary } from './badges'

interface ObservationReadBoundaryProps {
  observationId?: string
  children: (review: ObservationReview) => ReactNode
}

export function ObservationReadBoundary({ observationId, children }: ObservationReadBoundaryProps) {
  if (!observationId?.trim()) {
    return <ErrorState error={new AppError('validation', 'Open an observation with a valid observation ID.')} title="Observation ID is missing" />
  }
  return <ObservationRead observationId={observationId}>{children}</ObservationRead>
}

function ObservationRead({ observationId, children }: ObservationReadBoundaryProps & { observationId: string }) {
  const query = useObservationReview(observationId)
  return (
    <QueryBoundary query={query} label="observation review">
      {(review) => review.observation.id === observationId ? children(review) : (
        <ErrorState error={new AppError('contract_mismatch', 'The returned record does not match the requested observation.')} />
      )}
    </QueryBoundary>
  )
}
