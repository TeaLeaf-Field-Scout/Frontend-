import { RevisionComparison } from '@/features/capture'
import { Badge, Banner } from '@/shared/components'
import type { ObservationReview, RevisionRequest } from '../../domain/models'
import { CorrectionStatusBadge, OutcomeBadge } from './badges'
import { formatDateTime } from './format'
import styles from './review.module.css'

function RequestPanel({ request }: { request: RevisionRequest }) {
  return (
    <section className={styles.revisionRequest} aria-label={`Correction request ${request.correctionId}`}>
      <div className={styles.revisionRequestHeader}>
        <strong>{request.correctionId} · Requested on version {request.onRevision}</strong>
        <CorrectionStatusBadge status={request.status} />
      </div>
      <p className={styles.caption}>{request.requestedBy} · {formatDateTime(request.requestedAt)} · {request.items.join(', ')}</p>
      <p className={styles.note}>{request.message}</p>
    </section>
  )
}

export function ReviewRevisionComparison({ review }: { review: ObservationReview }) {
  const { observation, revisions, requests } = review
  const byId = new Map(revisions.map((revision) => [revision.id, revision]))
  const duplicateIds = new Set<string>()
  const seen = new Set<string>()
  for (const { id } of revisions) {
    if (seen.has(id)) duplicateIds.add(id)
    seen.add(id)
  }
  const hasForeignRevision = revisions.some(({ observationId }) => observationId !== observation.id)
  // Decisions in this contract are recorded under their snapshot, not in a parallel numbered list.
  const unresolvedDecisions = revisions.some((revision) => revision.decisions.length > 0
    && (!revision.id.trim() || duplicateIds.has(revision.id) || revision.observationId !== observation.id))
  const latestRows = revisions.filter(({ number }) => number === observation.revisionNumber)
  const latestId = latestRows.length === 1 ? latestRows[0].id : undefined
  const requestFor = (id: string) => {
    const revision = byId.get(id)
    if (!revision?.correctionId) return undefined
    return requests.find((request) => request.correctionId === revision.correctionId && request.requestedRevision === revision.number)
  }

  return (
    <div className={styles.stack}>
      {unresolvedDecisions && (
        <Banner tone="warning" title="Historical decision association unavailable">
          Some decisions reference snapshots without a unique revision ID for this observation.
        </Banner>
      )}
      {hasForeignRevision ? (
        <Banner tone="warning" title="Revision comparison unavailable">The submitted snapshots do not all belong to this observation.</Banner>
      ) : (
        <RevisionComparison
          key={observation.id}
          revisions={revisions}
          statusOf={({ id, number, correctionId }) => {
            const request = requestFor(id)
            const pending = request?.status === 'resubmitted' || request?.status === 'approved'
            return (
              <span className={styles.chipsInline}>
                {number === 1 && correctionId === null && <Badge tone="neutral">Original submission</Badge>}
                {id === latestId && <Badge tone="teal">Latest submitted</Badge>}
                {pending && <Badge tone="warning">Pending candidate</Badge>}
                <Badge tone="neutral">{byId.get(id)?.statusLabel ?? 'Status unavailable'}</Badge>
              </span>
            )
          }}
          requestFor={({ id }) => {
            const request = requestFor(id)
            return request ? <RequestPanel request={request} /> : null
          }}
          historyColumns={[{
            id: 'decisions',
            header: 'Decisions on this revision',
            cell: ({ id }) => {
              const revision = byId.get(id)
              if (!revision || duplicateIds.has(id)) return 'Association unavailable'
              if (!revision.decisions.length) return 'No decisions recorded'
              return (
                <div className={styles.stack}>
                  {revision.decisions.map((decision) => (
                    <div key={decision.id}>
                      <OutcomeBadge outcome={decision.outcome} />
                      <p className={styles.caption}>{decision.id} · {decision.decidedBy} · {formatDateTime(decision.decidedAt)}</p>
                      {decision.note && <p className={styles.note}>{decision.note}</p>}
                    </div>
                  ))}
                </div>
              )
            },
          }]}
        />
      )}
    </div>
  )
}
