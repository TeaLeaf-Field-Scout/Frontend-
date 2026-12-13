import { useContext, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  FilterSelect,
  PageHeader,
  Pagination,
  SearchInput,
  Tabs,
  usePageBreadcrumbs,
} from '@/shared/components'
import { useDebouncedValue } from '@/shared/hooks'
import { nextTableSort, sortTableRows } from '@/shared/hooks/useTableSort'
import { pageCount, paginate } from '@/shared/utilities/pagination'
import { REVIEW_STATUSES, REVIEW_STATUS_LABEL, type ReviewObservation, type ReviewStatus } from '../../domain/models'
import { defaultQueueFilters, observationQueueSearch, readObservationQueueContext, type ObservationQueueContext } from '../../dev/observationQueueContext'
import { ObservationQueueNavigationContext, readQueueNavigationState } from '../../dev/observationQueueNavigation'
import { observationLinkPath } from '../../dev/reviewPreviewPaths'

/** Review Queue sections in lifecycle order (Correction Requested, which waits for the worker, follows them). */
const TAB_ORDER: readonly ReviewStatus[] = ['submitted', 'in_review', 'verified', 'flagged', 'referred', 'resubmitted', 'decision', 'correction_requested']

import { countBy, scopedWorkspaceObservation } from '../../domain/rules'
import { QueryBoundary, ReviewStatusBadge } from '../components/badges'
import { reviewPaths } from '../components/format'
import { IdLink, Person } from '../components/parts'
import { useReviewWorkspace } from '../services/queries'
import { useReviewServices } from '../services/reviewServices'
import { useReviewClock } from '../services/useReviewClock'
import styles from '../components/review.module.css'

const PAGE_SIZE = 15
const DAY = 86_400_000

function availableFilter(value: string, ids: readonly string[]) {
  return ids.includes(value) ? value : 'all'
}

/** REV-02 Observation Review (formerly the Review Queue). */
export function ReviewQueuePage({ preview = false }: { preview?: boolean } = {}) {
  usePageBreadcrumbs([{ label: 'Review', to: reviewPaths.dashboard }, { label: 'Observation Review' }])
  const query = useReviewWorkspace()
  return (
    <QueryBoundary query={query} label="observation review">
      {(workspace) => {
        const scopedObservations = workspace.observations.filter(({ id }) => scopedWorkspaceObservation(workspace, id) !== undefined)
        // Finalised observations leave the queue 24 hours after their final decision (Observation History).
        const availableObservations = scopedObservations.filter((item) => !item.archivedAt)
        return (
          <Queue
            observations={availableObservations}
            archived={scopedObservations.length - availableObservations.length}
            estateIds={workspace.estates.map((estate) => estate.id)}
            divisions={workspace.divisions}
            preview={preview}
          />
        )
      }}
    </QueryBoundary>
  )
}

function Queue({ observations, archived, estateIds, divisions, preview }: {
  observations: ReviewObservation[]
  archived: number
  estateIds: string[]
  divisions: Array<{ id: string; name: string }>
  preview: boolean
}) {
  const { demo } = useReviewServices()
  const now = useReviewClock()
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const queueNavigation = useContext(ObservationQueueNavigationContext)
  const state = readQueueNavigationState(location.state)
  const entry = state?.observationQueueEntry ?? location.key
  const latestReturnSearch = navigationType === 'PUSH' && state?.returnToObservationQueue
    ? queueNavigation?.searches.get(entry) : undefined
  const query = latestReturnSearch ?? location.search
  const pending = useRef<{ entry: string; search: string; context: ObservationQueueContext } | undefined>(undefined)

  useLayoutEffect(() => {
    const draft = pending.current
    // An intermediate replacement may commit before the latest edit. A POP
    // always restores its own URL and drops any draft from the outgoing entry.
    if (draft && (navigationType !== 'REPLACE' || draft.entry !== entry || draft.search === location.search)) {
      pending.current = undefined
    }
  }, [entry, location, navigationType])

  useLayoutEffect(() => {
    if (latestReturnSearch !== undefined && latestReturnSearch !== location.search && !pending.current) {
      void navigate({ search: latestReturnSearch }, { replace: true, state: { observationQueueEntry: entry } })
    }
  }, [entry, latestReturnSearch, location.search, navigate])

  const fromUrl = readObservationQueueContext(query)
  const workers = [...new Map(observations.map((item) => [item.fieldWorker.id, item.fieldWorker.fullName])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const diseases = [...new Map(observations.map((item) => [item.suspectedDisease.id, item.suspectedDisease.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const context: ObservationQueueContext = {
    ...fromUrl,
    division: availableFilter(fromUrl.division, divisions.map(({ id }) => id)),
    disease: availableFilter(fromUrl.disease, diseases.map(([id]) => id)),
    worker: availableFilter(fromUrl.worker, workers.map(([id]) => id)),
  }
  const { tab, search, division, disease, worker, source, captured, sort } = context
  const term = useDebouncedValue(search.trim().toLowerCase(), 200)
  const counts = countBy(observations, (item) => item.reviewStatus, REVIEW_STATUSES)
  const filtered = observations.filter(
    (item) =>
      (tab === 'all' || item.reviewStatus === tab) &&
      (division === 'all' || item.division.id === division) &&
      (disease === 'all' || item.suspectedDisease.id === disease) &&
      (worker === 'all' || item.fieldWorker.id === worker) &&
      (source === 'all' || (source === 'task') === (item.assignmentId !== null)) &&
      (captured === 'all' || now.getTime() - new Date(item.capturedAt).getTime() <= Number(captured) * DAY) &&
      (!term || `${item.id} ${item.fieldWorker.fullName}`.toLowerCase().includes(term)),
  )
  const rows = sortTableRows(filtered, {
    observation: (row) => row.id,
    division: (row) => row.division.name,
    worker: (row) => row.fieldWorker.fullName,
    status: (row) => REVIEW_STATUS_LABEL[row.reviewStatus],
  }, sort)
  const filtersActive = search !== '' || division !== 'all' || disease !== 'all' || worker !== 'all' || source !== 'all' || captured !== '30'
  const currentPage = Math.min(context.page, pageCount(filtered.length, PAGE_SIZE))
  const returnSearch = observationQueueSearch({ ...context, page: currentPage })
  const emptyState = observations.length === 0
    ? <EmptyState icon="inbox" title="No observations available in your current workspace" />
    : tab !== 'all' && counts[tab] === 0
      ? <EmptyState icon="inbox" title="No observations match the selected status" message="Choose another status to broaden the results." />
      : <EmptyState title="No observations match these filters" message="Change the status tab, search or filters to see more observations." />

  function updateContext(changes: Partial<ObservationQueueContext> | ((current: ObservationQueueContext) => Partial<ObservationQueueContext>)) {
    const draft = pending.current
    const current = draft?.context ?? context
    const next = { ...current, page: 1, ...(typeof changes === 'function' ? changes(current) : changes) }
    const search = observationQueueSearch(next)
    if (search === (draft?.search ?? query)) return
    pending.current = { entry, search, context: next }
    queueNavigation?.remember(entry, search)
    void navigate({ search }, { replace: true, state: { observationQueueEntry: entry } })
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Observation Review"
        subtitle={`${observations.length} observations in ${estateIds.join(', ')}${archived ? ` · ${archived} in Observation History` : ''}${demo ? ' · demo data' : ''}`}
      />
      <Tabs<ObservationQueueContext['tab']>
        label="Review status"
        value={tab}
        onChange={(tab) => updateContext({ tab })}
        items={[{ id: 'all', label: 'All', count: observations.length }, ...TAB_ORDER.map((status) => ({ id: status, label: REVIEW_STATUS_LABEL[status], count: counts[status] }))]}
      />
      {preview ? (
        <p className={styles.note}>Select an observation ID to view its read-only details.</p>
      ) : (
        <>
          {tab === 'referred' && <p className={styles.note}>Waiting for the disease expert to confirm a diagnosis.</p>}
          {tab === 'correction_requested' && <p className={styles.note}>Waiting for the field worker to send a corrected revision.</p>}
        </>
      )}
      <Card>
        <div className={styles.filterBar}>
          <SearchInput label="Search observations" placeholder="Search by observation ID or field worker" width={420} value={search} onChange={(event) => updateContext({ search: event.target.value })} />
          <FilterSelect label="Division" value={division} onChange={(division) => updateContext({ division })} options={[{ value: 'all', label: 'All' }, ...divisions.map((item) => ({ value: item.id, label: item.name }))]} />
          <FilterSelect label="Disease" value={disease} onChange={(disease) => updateContext({ disease })} options={[{ value: 'all', label: 'All' }, ...diseases.map(([id, name]) => ({ value: id, label: name }))]} />
          <FilterSelect label="Field worker" value={worker} onChange={(worker) => updateContext({ worker })} options={[{ value: 'all', label: 'All' }, ...workers.map(([id, name]) => ({ value: id, label: name }))]} />
          <FilterSelect<ObservationQueueContext['source']>
            label="Source"
            value={source}
            onChange={(source) => updateContext({ source })}
            options={[
              { value: 'all', label: 'All' },
              { value: 'task', label: 'Task-linked' },
              { value: 'independent', label: 'Independent' },
            ]}
          />
          <FilterSelect<ObservationQueueContext['captured']>
            label="Captured"
            value={captured}
            onChange={(captured) => updateContext({ captured })}
            options={[
              { value: '30', label: 'Last 30 days' },
              { value: '7', label: 'Last 7 days' },
              { value: 'all', label: 'All dates' },
            ]}
          />
          <Button variant="ghost" icon="refresh" onClick={() => updateContext(defaultQueueFilters)} disabled={!filtersActive}>
            Reset filters
          </Button>
        </div>
        <DataTable<ReviewObservation>
          caption="Observations awaiting or completed review"
          rows={paginate(rows, currentPage, PAGE_SIZE)}
          rowKey={(row) => row.id}
          sort={sort}
          onSort={(id) => updateContext((current) => ({ sort: nextTableSort(id, current.sort) }))}
          empty={emptyState}
          columns={[
            { id: 'observation', header: 'Observation', sortable: true, cell: (row) => {
              const path = preview ? observationLinkPath(row.id) : undefined
              return path ? <IdLink to={`${path}${returnSearch}`} state={{ observationQueueEntry: entry }}>{row.id}</IdLink> : row.id
            } },
            { id: 'division', header: 'Division', sortable: true, cell: (row) => row.division.name },
            { id: 'worker', header: 'Field worker', sortable: true, cell: (row) => <Person name={row.fieldWorker.fullName} /> },
            { id: 'status', header: 'Review status', sortable: true, cell: (row) => <ReviewStatusBadge status={row.reviewStatus} /> },
          ]}
        />
        {filtered.length > 0 && <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={(page) => updateContext({ page })} itemLabel="observations" />}
      </Card>
    </div>
  )
}
