import type { ReactNode } from 'react'
import { ButtonLink, Card, EmptyState } from '@/shared/components'
import type { Correction } from '../../domain/models'
import { useReviewWorkspace } from '../services/queries'
import { QueryBoundary } from './badges'

export function CorrectionReadBoundary({ id, queue, label, children }: {
  id: string | undefined
  queue: string
  label: string
  children: (correction: Correction, related: boolean) => ReactNode
}) {
  const query = useReviewWorkspace()
  return (
    <QueryBoundary query={query} label={label}>
      {({ corrections, observations }) => {
        const correction = corrections.find((item) => item.id === id)
        return correction
          ? children(correction, observations.some((item) => item.id === correction.observation.id))
          : <Card>
              <EmptyState title="Correction unavailable" message="This correction is unavailable in the preview workspace."
                action={<ButtonLink variant="secondary" to={queue}>Back to correction queue</ButtonLink>} />
            </Card>
      }}
    </QueryBoundary>
  )
}
