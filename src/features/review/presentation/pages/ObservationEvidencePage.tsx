import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router'
import { EvidenceViewer } from '@/features/capture'
import { Card, EmptyState, PageHeader } from '@/shared/components'
import { observationNavigationState, queueReturnState } from '../../dev/observationQueueNavigation'
import { observationEvidencePath, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { matchesEvidenceObservation, resolveEvidenceRevision, revisionEvidence } from '../../domain/observationEvidence'
import { scopedWorkspaceObservation } from '../../domain/rules'
import { QueryBoundary } from '../components/badges'
import { ObservationReadBoundary } from '../components/ObservationReadBoundary'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

function decodeFormComponent(raw: string) {
  try {
    return decodeURIComponent(raw.replaceAll('+', ' '))
  } catch {
    return undefined
  }
}

function readRevisionId(search: string) {
  let revisionId: string | undefined
  for (const field of search.replace(/^\?/, '').split('&')) {
    const separator = field.indexOf('=')
    const name = separator === -1 ? field : field.slice(0, separator)
    if (decodeFormComponent(name) !== 'revision') continue
    if (revisionId !== undefined || separator === -1) return undefined
    // Decode the raw value before a forgiving parser can turn malformed bytes into an identity.
    revisionId = decodeFormComponent(field.slice(separator + 1))
    if (!revisionId) return undefined
  }
  return revisionId
}

export function ObservationEvidencePage() {
  const { observationId } = useParams()
  const { pathname, search } = useLocation()
  const revisionId = readRevisionId(search)
  const path = observationId && revisionId && observationEvidencePath(observationId, revisionId)

  // Compare the raw path too. A noncanonical escape can decode to a different recorded ID.
  return path && path.split('?')[0] === pathname
    ? <ScopedEvidence observationId={observationId} revisionId={revisionId} search={search} />
    : <EvidenceFrame search={search}><UnavailableEvidence /></EvidenceFrame>
}

function ScopedEvidence({ observationId, revisionId, search }: { observationId: string; revisionId: string; search: string }) {
  const query = useReviewWorkspace()
  return (
    <QueryBoundary query={query} label="evidence workspace">
      {(workspace) => {
        const observation = scopedWorkspaceObservation(workspace, observationId)
        if (!observation) return <EvidenceFrame search={search}><UnavailableEvidence /></EvidenceFrame>

        return (
          <ObservationReadBoundary observationId={observationId}>
            {(review) => {
              if (!matchesEvidenceObservation(observation, review.observation)) {
                return <EvidenceFrame search={search}><UnavailableEvidence /></EvidenceFrame>
              }
              const revision = resolveEvidenceRevision(review, revisionId)
              return (
                <EvidenceFrame observationId={observationId} search={search}>
                  {revision ? (
                    <Card title={`Revision ${revision.number} · ${revision.id}`}>
                      <div className={styles.stack}>
                        <EvidenceViewer key={JSON.stringify([observationId, revision.id])} evidence={revisionEvidence(revision, review.evidence)} />
                      </div>
                    </Card>
                  ) : <UnavailableEvidence />}
                </EvidenceFrame>
              )
            }}
          </ObservationReadBoundary>
        )
      }}
    </QueryBoundary>
  )
}

function EvidenceFrame({ observationId, search, children }: { observationId?: string; search: string; children: ReactNode }) {
  const { state } = useLocation()
  const title = useRef<HTMLSpanElement>(null)
  useEffect(() => { title.current?.focus() }, [])
  return (
    <div className={styles.page}>
      <PageHeader
        title={<span ref={title} tabIndex={-1}>Observation Evidence Viewer</span>}
        subtitle={observationId}
        back={observationId
          ? { to: reviewPreviewPaths.observation(observationId, search), label: 'Back to observation review', state: observationNavigationState(state) }
          : { to: reviewPreviewPaths.queue(search), label: 'Back to Queue', state: queueReturnState(state) }}
      />
      {children}
    </div>
  )
}

function UnavailableEvidence() {
  return <EmptyState title="Evidence viewer unavailable in this preview" message="The requested observation or revision could not be resolved." />
}
