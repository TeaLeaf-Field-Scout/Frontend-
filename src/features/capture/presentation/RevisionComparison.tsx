import { useState, type ReactNode } from 'react'
import { Badge, Banner, Button, DataTable, EmptyState, Modal, SelectField, type DataTableColumn } from '@/shared/components'
import { formatDate, formatDateTime } from '@/shared/utilities/format'
import { changeSummary, hasRevisionNumber, orderSubmissions, revisionDifferences, submissionTime, type ComparableRevision } from '../domain/revision'
import { EvidenceImage } from './EvidenceImage'
import { resolveEvidenceAssets } from './evidenceAssets'
import styles from './RevisionComparison.module.css'

interface RevisionSelection {
  previousId: string
  comparedId: string
}

interface RevisionComparisonProps {
  revisions: readonly ComparableRevision[]
  initialSelection?: RevisionSelection
  fixedSelection?: RevisionSelection
  statusOf?: (revision: ComparableRevision) => ReactNode
  requestFor?: (revision: ComparableRevision) => ReactNode
  historyColumns?: readonly DataTableColumn<ComparableRevision>[]
}

const emptySelection: RevisionSelection = { previousId: '', comparedId: '' }

function versionLabel({ number, id }: ComparableRevision) {
  return hasRevisionNumber(number) ? `Version ${number}` : id
}

function submittedLabel({ submittedAt }: ComparableRevision) {
  if (!Number.isFinite(submissionTime(submittedAt))) return 'Submission time unavailable'
  return submittedAt.includes('T') ? formatDateTime(submittedAt) : formatDate(submittedAt)
}

export function RevisionComparison({ revisions, initialSelection, fixedSelection, statusOf, requestFor, historyColumns = [] }: RevisionComparisonProps) {
  const ordered = orderSubmissions(revisions)
  const [selection, setSelection] = useState(() => {
    const previous = ordered?.at(-2)
    const compared = ordered?.at(-1)
    return initialSelection ?? (previous && compared ? { previousId: previous.id, comparedId: compared.id } : emptySelection)
  })
  const [enlargedId, setEnlargedId] = useState<string | null>(null)
  const byId = new Map(revisions.map((revision) => [revision.id, revision]))
  if (revisions.length === 0) return <EmptyState title="No revisions available" />
  if (byId.size !== revisions.length || revisions.some(({ id }) => !id.trim())) {
    return <Banner tone="warning" title="Revision comparison unavailable">The submitted snapshots have missing or duplicate revision IDs.</Banner>
  }
  if (new Set(revisions.map(({ observationId }) => observationId)).size !== 1) {
    return <Banner tone="warning" title="Revision comparison unavailable">The submitted snapshots belong to different observations.</Banner>
  }

  const activeSelection = fixedSelection ?? selection
  const left = byId.get(activeSelection.previousId)
  const right = byId.get(activeSelection.comparedId)
  const orderIndex = new Map(ordered?.map(({ id }, index) => [id, index]))
  const validOrder = !ordered || (orderIndex.get(activeSelection.previousId) ?? Infinity) < (orderIndex.get(activeSelection.comparedId) ?? -1)
  const rows = left && right && left.id !== right.id && validOrder ? revisionDifferences(left, right) : null
  const changedCount = rows?.filter(({ changed }) => changed).length ?? 0
  const options = (ordered ?? revisions).map((revision) => ({
    value: revision.id,
    label: hasRevisionNumber(revision.number) ? `${versionLabel(revision)} · ${revision.id}` : `${revision.id} · version number unavailable`,
  }))
  const enlarged = enlargedId ? byId.get(enlargedId) : undefined

  function side(revision: ComparableRevision, position: string) {
    return (
      <section className={styles.side} aria-label={`${position}: ${revision.id}`}>
        <div className={styles.sideHeader}>
          <h3 className={styles.sideTitle}>{versionLabel(revision)}</h3>
          <div className={styles.badges}>{statusOf?.(revision)}</div>
        </div>
        <p className={styles.meta}>{revision.id} · {submittedLabel(revision)} · {revision.submittedBy.fullName}</p>
        <EvidenceImage evidence={revision.photo} />
        {revision.photo && resolveEvidenceAssets(revision.photo.imageId) && (
          <div>
            <Button variant="secondary" icon="expand" onClick={() => setEnlargedId(revision.id)}>
              Enlarge evidence for {revision.id}
            </Button>
          </div>
        )}
      </section>
    )
  }

  function inspectPair(revision: ComparableRevision): RevisionSelection | undefined {
    if (!ordered) return undefined
    const index = orderIndex.get(revision.id)
    if (index === undefined) return undefined
    const previous = index > 0 ? ordered[index - 1] : revision
    const compared = index > 0 ? revision : ordered[index + 1]
    return compared && { previousId: previous.id, comparedId: compared.id }
  }

  return (
    <div className={styles.comparison}>
      {revisions.length === 1 ? (
        <>
          <Banner tone="info" title="No previous version">Only one submitted snapshot is available.</Banner>
          {side(revisions[0], 'Submitted revision')}
        </>
      ) : (
        <>
          {!fixedSelection && !ordered && <Banner tone="warning" title="Submission order unavailable">Choose two revision IDs to compare their fields.</Banner>}
          {!fixedSelection && (
          <div className={styles.selectors}>
            <SelectField label={ordered ? 'Previous revision' : 'Left revision'} options={options} placeholder="Select a revision"
              value={left?.id ?? ''} onChange={(event) => setSelection({ ...selection, previousId: event.target.value })} />
            <SelectField label={ordered ? 'Compared revision' : 'Right revision'} options={options} placeholder="Select a revision"
              value={right?.id ?? ''} onChange={(event) => setSelection({ ...selection, comparedId: event.target.value })} />
            {rows && <Badge tone={changedCount ? 'warning' : 'neutral'}>{changedCount ? `${changedCount} field${changedCount === 1 ? '' : 's'} changed` : 'No field changes'}</Badge>}
          </div>
          )}
          {rows && left && right ? (
            <>
              <div className={styles.pair}>{side(left, ordered ? 'Previous revision' : 'Left revision')}{side(right, 'Compared revision')}</div>
              {requestFor?.(right)}
              <p className={styles.meta}>Evidence differences compare recorded asset references.</p>
              <div className={styles.scroll} role="region" aria-label="Revision differences scroll area" tabIndex={0}>
                <table className={styles.table}>
                  <caption className="tl-visually-hidden">Field differences between {left.id} and {right.id}</caption>
                  <thead>
                    <tr><th scope="col">Field</th><th scope="col">{versionLabel(left)}</th><th scope="col">{versionLabel(right)}</th><th scope="col">Change</th></tr>
                  </thead>
                  <tbody>
                    {rows.map(({ field, before, after, changed }) => (
                      <tr key={field} className={changed ? styles.changed : undefined}>
                        <th scope="row">{field}</th><td>{before}</td><td>{after}</td>
                        <td><Badge tone={changed ? 'warning' : 'neutral'}>{changed ? 'Changed' : 'No change'}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p role="status" className={styles.meta}>
              {!left || !right ? 'Select two available revisions.' : left.id === right.id ? 'Select two different revisions.' : 'Select an earlier revision on the left.'}
            </p>
          )}
        </>
      )}
      <h3 className={styles.sectionTitle}>Revision history</h3>
      <DataTable
        caption="Revision history"
        rows={ordered ? [...ordered].reverse() : revisions}
        rowKey={({ id }) => id}
        columns={[
          { id: 'version', header: 'Version', cell: ({ number }) => hasRevisionNumber(number) ? number : 'Unavailable' },
          { id: 'id', header: 'Revision ID', cell: ({ id }) => id },
          { id: 'submitted', header: 'Submitted', cell: submittedLabel },
          { id: 'changes', header: 'Changes', cell: (revision) => {
            if (!ordered) return 'Submission order unavailable'
            const index = orderIndex.get(revision.id) ?? 0
            const previous = ordered[index - 1]
            return previous ? changeSummary(previous, revision) : 'First recorded submission'
          } },
          ...(statusOf ? [{ id: 'status', header: 'Status', cell: statusOf }] : []),
          ...historyColumns,
          ...(!fixedSelection && ordered && revisions.length > 1 ? [{
            id: 'inspect', header: 'Compare', cell: (revision: ComparableRevision) => {
              const pair = inspectPair(revision)
              if (!pair) return null
              const shown = pair.previousId === selection.previousId && pair.comparedId === selection.comparedId
              return <Button variant="ghost" icon="eye" disabled={shown} onClick={() => setSelection(pair)} aria-label={`Inspect ${revision.id}`}>{shown ? 'Shown above' : 'Inspect'}</Button>
            },
          }] : []),
        ]}
      />
      <Modal open={Boolean(enlarged)} title={`Evidence illustration · ${enlarged?.id ?? ''}`} size="large" onClose={() => setEnlargedId(null)}>
        {enlarged && <EvidenceImage evidence={enlarged.photo} />}
      </Modal>
    </div>
  )
}
