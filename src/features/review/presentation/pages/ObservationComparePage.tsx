import { useLocation, useParams } from 'react-router'
import { Banner, Card, PageHeader, usePageBreadcrumbs } from '@/shared/components'
import { observationNavigationState } from '../../dev/observationQueueNavigation'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { ReviewRevisionComparison } from '../components/ReviewRevisionComparison'
import styles from '../components/review.module.css'

export function ObservationComparePage({ preview = false }: { preview?: boolean } = {}) {
  const { observationId } = useParams()
  const { search, state } = useLocation()
  usePageBreadcrumbs([
    { label: 'Review' },
    { label: 'Observation Review' },
    ...(observationId ? [{ label: observationId }] : []),
    { label: 'Compare Versions' },
  ])
  return (
    <ObservationReadBoundary observationId={observationId}>
      {(review) => (
        <div className={styles.page}>
          <PageHeader
            title={`Compare Versions · ${review.observation.id}`}
            back={preview ? { to: reviewPreviewPaths.observation(review.observation.id, search), label: 'Back to observation', state: observationNavigationState(state) } : undefined}
          />
          <Banner tone="info" title="Development preview · Read-only">
            Compare submitted snapshots and inspect their recorded history.
          </Banner>
          <Card title="Versions">
            <ReviewRevisionComparison review={review} />
          </Card>
        </div>
      )}
    </ObservationReadBoundary>
  )
}
