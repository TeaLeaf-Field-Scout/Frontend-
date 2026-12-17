import type { ReactNode } from 'react'
import { ButtonLink, Card, EmptyState } from '@/shared/components'
import type { Correction } from '../../domain/models'
import { scopedCorrections, scopedWorkspaceObservations } from '../../domain/rules'
import { matchesEvidenceObservation } from '../../domain/observationEvidence'
import { correctionLinkPath, observationLinkPath } from '../../dev/reviewPreviewPaths'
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
      {(workspace) => {
        const correction = id && correctionLinkPath(id) ? scopedCorrections(workspace).find((item) => item.id === id) : undefined
        const observation = correction && scopedWorkspaceObservations(workspace).find((item) => item.id === correction.observation.id)
        const related = !!(correction && observation && matchesEvidenceObservation(correction.observation, observation)
          && observationLinkPath(observation.id))
        return correction
          ? children(correction, related)
          : <Card>
              <EmptyState title="Correction unavailable" message="This correction is unavailable in the preview workspace."
                action={<ButtonLink variant="secondary" to={queue}>Back to correction queue</ButtonLink>} />
            </Card>
      }}
    </QueryBoundary>
  )
}
