import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { Card, DataTable, EmptyState, PageHeader, tabPanelProps, Tabs } from '@/shared/components'
import { useTableSort } from '@/shared/hooks'
import { correctionLinkPath } from '../../dev/reviewPreviewPaths'
import { CORRECTION_STATUSES, CORRECTION_STATUS_LABEL, type Correction, type CorrectionStatus } from '../../domain/models'
import { countBy, isOpenCorrection, scopedCorrections } from '../../domain/rules'
import { CorrectionStatusBadge, QueryBoundary } from '../components/badges'
import { formatDate } from '../components/format'
import { IdLink, Person } from '../components/parts'
import { useReviewWorkspace } from '../services/queries'
import styles from '../components/review.module.css'

type Tab = 'open' | CorrectionStatus

const lifecycleStatuses = ['requested', 'resubmitted', 'approved', 'applied'] as const

const revisionLabels: Record<CorrectionStatus, string> = {
  requested: 'requested',
  resubmitted: 'pending',
  approved: 'pending',
  applied: 'applied',
  rejected: 'rejected',
}

export function CorrectionQueuePage() {
  const query = useReviewWorkspace()
  const tabId = useId()
  const [params, setParams] = useSearchParams()
  const tab = CORRECTION_STATUSES.find((status) => status === params.get('status')) ?? 'open'

  return (
    <div className={styles.page}>
      <PageHeader title="Correction Queue" subtitle="View correction requests and their recorded revision status." />
      <QueryBoundary query={query} label="correction queue">
        {(workspace) => {
          const corrections = scopedCorrections(workspace)
          const counts = countBy(corrections, (item) => item.status, CORRECTION_STATUSES)
          const open = corrections.filter((item) => isOpenCorrection(item.status))
          const rows = tab === 'open' ? open : corrections.filter((item) => item.status === tab)

          return (
            <>
              <Tabs<Tab>
                idBase={tabId}
                label="Correction status"
                value={tab}
                onChange={(value) => setParams(value === 'open' ? {} : { status: value }, { replace: true })}
                items={[
                  { id: 'open', label: 'Open', count: open.length },
                  ...CORRECTION_STATUSES.map((status) => ({ id: status, label: CORRECTION_STATUS_LABEL[status], count: counts[status] })),
                ]}
              />
              <div className={styles.withSide}>
                <div {...tabPanelProps(tabId, tab)}>
                  <Card>
                    <CorrectionTable rows={rows} workspaceEmpty={corrections.length === 0} search={params.toString()} />
                  </Card>
                </div>
                <Card title="Correction lifecycle">
                  <p className={styles.caption}>Recorded counts in this preview workspace</p>
                  <ul className={styles.lifecycle}>
                    {lifecycleStatuses.map((status) => (
                      <li key={status}>
                        <span className={styles.stepTitle}>{CORRECTION_STATUS_LABEL[status]}</span>
                        <span className={styles.count}>{counts[status]}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function CorrectionTable({ rows, workspaceEmpty, search }: { rows: Correction[]; workspaceEmpty: boolean; search: string }) {
  const table = useTableSort(rows, {
    correction: (row) => row.id,
    observation: (row) => row.observation.id,
    division: (row) => row.observation.division.name,
    requested: (row) => row.requestedAt,
    status: (row) => row.status,
  })

  return (
    <DataTable<Correction>
      caption="Correction requests"
      rows={table.rows}
      rowKey={(row) => row.id}
      sort={table.sort}
      onSort={table.onSort}
      empty={workspaceEmpty
        ? <EmptyState title="No correction requests in this workspace" />
        : <EmptyState title="No corrections match this status" message="Choose another correction status." />}
      columns={[
        { id: 'correction', header: 'Correction', sortable: true, cell: (row) => {
          const path = correctionLinkPath(row.id, search)
          return path ? <IdLink to={path}>{row.id}</IdLink> : row.id
        } },
        { id: 'observation', header: 'Observation', sortable: true, cell: (row) => row.observation.id },
        { id: 'division', header: 'Division', sortable: true, cell: (row) => row.observation.division.name },
        { id: 'requestedBy', header: 'Requested by', cell: (row) => <Person name={row.requestedBy.fullName} /> },
        { id: 'requested', header: 'Requested', sortable: true, cell: (row) => formatDate(row.requestedAt) },
        { id: 'status', header: 'Correction status', sortable: true, cell: (row) => <CorrectionStatusBadge status={row.status} /> },
        { id: 'revision', header: 'Revision', cell: (row) => `${row.requestedRevision} (${revisionLabels[row.status]})` },
      ]}
    />
  )
}
