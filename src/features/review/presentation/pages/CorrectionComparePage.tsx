import { useLocation, useParams } from 'react-router'
import { RevisionComparison } from '@/features/capture'
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { resolveCorrectionRevisions } from '../../domain/correctionRevisions'
import type { Correction, ObservationReview } from '../../domain/models'
import { CorrectionStatusBadge } from '../components/badges'
import { CorrectionReadBoundary } from '../components/CorrectionReadBoundary'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { Fields } from '../components/parts'
import { formatDateTime } from '../components/format'
import styles from '../components/review.module.css'

export function CorrectionComparePage() {
  const { correctionId } = useParams()
  const { search } = useLocation()
  return (
    <div className={styles.page}>
      <CorrectionReadBoundary id={correctionId} queue={reviewPreviewPaths.correctionQueue(search)} label="correction comparison">
        {(correction, related) => (
          <>
            <PageHeader title="Original vs Revised" subtitle={`${correction.id} · ${correction.observation.id} · ${correction.observation.division.name}`}
              back={{ to: reviewPreviewPaths.correction(correction.id, search), label: 'Back to correction' }}
              actions={
                <>
                  <CorrectionStatusBadge status={correction.status} />
                  {related && <ButtonLink variant="secondary" to={reviewPreviewPaths.observation(correction.observation.id)}>Open observation review</ButtonLink>}
                </>
              } />
            <Card title="Correction request">
              <Fields items={[
                { label: 'Requested by', value: correction.requestedBy.fullName },
                { label: 'Requested', value: formatDateTime(correction.requestedAt) },
                { label: 'Requested revision', value: correction.requestedRevision },
                { label: 'Reason and instructions', value: correction.message || 'Not recorded' },
              ]} />
              {correction.items.length > 0 && <p className={styles.note}>{correction.items.join(' · ')}</p>}
            </Card>
            {correction.status === 'requested' && !correction.revision ? (
              <EmptyState title="No revision to compare" message="No candidate submission is recorded for this correction." />
            ) : related ? (
              <ObservationReadBoundary observationId={correction.observation.id}>
                {(review) => <CorrectionComparison correction={correction} review={review} />}
              </ObservationReadBoundary>
            ) : (
              <EmptyState title="Correction comparison unavailable" message="The related observation is unavailable in the preview workspace." />
            )}
          </>
        )}
      </CorrectionReadBoundary>
    </div>
  )
}

function CorrectionComparison({ correction, review }: { correction: Correction; review: ObservationReview }) {
  const { pair, latest } = resolveCorrectionRevisions(correction, review)
  if (!pair) {
    return <EmptyState title="Correction comparison unavailable" message="The recorded base and candidate references are missing or inconsistent." />
  }
  const { base, candidate } = pair
  return (
    <Card title="Correction revisions">
      <Fields items={[
        { label: 'Latest submitted revision', value: latest?.id ?? 'Unavailable or inconsistent reference' },
        { label: 'Review effective revision', value: 'Not available in the preview' },
      ]} />
      <RevisionComparison
        revisions={[base, candidate]}
        fixedSelection={{ previousId: base.id, comparedId: candidate.id }}
        statusOf={({ id }) => <Badge tone="neutral">{id === base.id ? 'Correction base' : 'Correction candidate'}</Badge>}
      />
    </Card>
  )
}
