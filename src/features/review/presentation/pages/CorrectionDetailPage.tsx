import { useLocation, useParams } from 'react-router'
import { Badge, ButtonLink, Card, PageHeader } from '@/shared/components'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import type { Correction, ObservationReview } from '../../domain/models'
import { resolveCorrectionRevisions } from '../../domain/correctionRevisions'
import { correctionSteps } from '../../domain/rules'
import { CorrectionStatusBadge, ReviewStatusBadge } from '../components/badges'
import { CorrectionReadBoundary } from '../components/CorrectionReadBoundary'
import { formatDateTime } from '../components/format'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import { Fields, IdLink } from '../components/parts'
import styles from '../components/review.module.css'

const unavailable = 'Not recorded'

export function CorrectionDetailPage() {
  const { correctionId } = useParams()
  const { search } = useLocation()
  const back = { to: reviewPreviewPaths.correctionQueue(search), label: 'Back to correction queue' }

  return (
    <div className={styles.page}>
      <CorrectionReadBoundary id={correctionId} queue={back.to} label="correction details">
        {(correction, related) => {
          const observation = correction.observation
          return (
            <>
              <PageHeader title={`Correction ${correction.id}`} subtitle={`${observation.estate.name} · ${observation.division.name}`}
                back={back} actions={<CorrectionStatusBadge status={correction.status} />} />
              <Card title="Recorded correction history">
                <Fields items={correctionSteps(correction)
                  .filter(({ detail }) => detail)
                  .map(({ label, detail }) => ({ label, value: formatDateTime(detail) }))} />
              </Card>
              <div className={styles.split}>
                <Card title="Request">
                  <Fields items={[
                    { label: 'Observation', value: related
                      ? <IdLink to={reviewPreviewPaths.observation(observation.id)}>{observation.id}</IdLink>
                      : observation.id },
                    { label: 'Estate', value: `${observation.estate.name} (${observation.estate.id})` },
                    { label: 'Division', value: `${observation.division.name} (${observation.division.id})` },
                    { label: 'Observation status', value: <ReviewStatusBadge status={observation.reviewStatus} /> },
                    { label: 'Field worker', value: observation.fieldWorker.fullName },
                    { label: 'Requested by', value: `${correction.requestedBy.fullName} (${correction.requestedBy.id})` },
                    { label: 'Requested', value: formatDateTime(correction.requestedAt) },
                    { label: 'Requested revision', value: correction.requestedRevision },
                    { label: 'Reason and instructions', value: correction.message || unavailable },
                  ]} />
                  {correction.items.length > 0 && (
                    <div className={styles.chips} aria-label="Requested corrections">
                      {correction.items.map((item, index) => <Badge key={index} tone="neutral">{item}</Badge>)}
                    </div>
                  )}
                </Card>
                <Card title="Revision references">
                  {related ? (
                    <ObservationReadBoundary observationId={observation.id}>
                      {(review) => <RevisionReferences correction={correction} review={review} search={search} />}
                    </ObservationReadBoundary>
                  ) : <p>The related observation record is unavailable.</p>}
                  <Fields items={[
                    { label: 'Review effective revision', value: 'Not available in the preview' },
                    { label: 'Recorded applied revision', value: correction.appliedRevision ?? unavailable },
                    { label: 'Requested evidence reference', value: correction.evidenceImageId ?? unavailable },
                  ]} />
                </Card>
              </div>
              {correction.rejection && (
                <Card title="Recorded rejection">
                  <Fields items={[
                    { label: 'Rejected by', value: correction.rejection.by.fullName },
                    { label: 'Rejected on', value: formatDateTime(correction.rejection.at) },
                    { label: 'Reason', value: correction.rejection.reason },
                    { label: 'Message', value: correction.rejection.message || unavailable },
                  ]} />
                </Card>
              )}
            </>
          )
        }}
      </CorrectionReadBoundary>
    </div>
  )
}

function RevisionReferences({ correction, review, search }: { correction: Correction; review: ObservationReview; search: string }) {
  const { base, latest, candidate, pair } = resolveCorrectionRevisions(correction, review)
  const matchedCandidate = candidate?.recorded
  const missingReference = 'Unavailable or inconsistent reference'

  return (
    <>
      <Fields items={[
        { label: 'Correction base revision', value: base?.id ?? missingReference },
        { label: 'Latest submitted revision', value: latest?.id ?? missingReference },
        { label: 'Correction candidate revision', value: matchedCandidate?.id
          ?? (correction.revision || correction.status !== 'requested' ? missingReference : unavailable) },
        ...(matchedCandidate ? [{ label: 'Candidate submitted', value: formatDateTime(matchedCandidate.submittedAt) }] : []),
      ]} />
      {matchedCandidate && matchedCandidate.changes.length > 0 && (
        <Fields items={matchedCandidate.changes.map(({ field, after }) => ({ label: field, value: after }))} />
      )}
      {pair && <ButtonLink variant="secondary" to={reviewPreviewPaths.correctionCompare(correction.id, search)}>Compare revisions</ButtonLink>}
    </>
  )
}
