import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  Button,
  Card,
  DataTable,
  FilterSelect,
  PageHeader,
  SearchInput,
  usePageBreadcrumbs,
} from '@/shared/components'
import { useTableSort } from '@/shared/hooks'

import type { CaseDiagnosis, CaseRecord, CasesWorkspace } from '../../domain/models'

import {
  casesPaths,
  formatCaseDate,
} from '../components/format'

import {
  CaseStatusBadge,
  CasesQueryBoundary,
  SeverityBadge,
} from '../components/badges'
import { CaseIdLink, CasePerson } from '../components/parts'

import { useCasesWorkspace } from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/CaseHistoryPage.module.css'

type HistoryStatusFilter = 'all' | 'diagnosed' | 'closed'
type HistoryEstateFilter = 'all' | 'EST-001' | 'EST-002'

type HistoryCase = CaseRecord & {
  diagnosis: CaseDiagnosis
}

const DEFAULT_FILTER = 'all' as const
const DIAGNOSED_STATUS = 'diagnosed' as const
const CLOSED_STATUS = 'closed' as const
const SEARCH_WIDTH = 420

const STATUS_OPTIONS = [
  { value: DEFAULT_FILTER, label: 'All statuses' },
  { value: DIAGNOSED_STATUS, label: 'Diagnosed' },
  { value: CLOSED_STATUS, label: 'Closed' },
] as const

const ESTATE_OPTIONS = [
  { value: DEFAULT_FILTER, label: 'All estates' },
  { value: 'EST-001', label: 'EST-001' },
  { value: 'EST-002', label: 'EST-002' },
] as const

/** Type guard matching finalized cases (diagnosed or closed) with an official diagnosis. */
function isHistoryCase(record: CaseRecord): record is HistoryCase {
  return (
    (record.status === DIAGNOSED_STATUS || record.status === CLOSED_STATUS) &&
    record.diagnosis !== undefined
  )
}

/**
 * CASE-09: Case History.
 * Displays diagnosed and closed Cases with search, filters, and sortable audit columns.
 */
export function CaseHistoryPage() {
  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Case History' },
  ])
  const workspaceQuery = useCasesWorkspace()

  return (
    <CasesQueryBoundary query={workspaceQuery} label="case history">
      {(workspace) => <CaseHistoryContent workspace={workspace} />}
    </CasesQueryBoundary>
  )
}

/** Renders filterable, sortable history records for finalized Cases. */
function CaseHistoryContent({ workspace }: { workspace: CasesWorkspace }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>(DEFAULT_FILTER)
  const [estateFilter, setEstateFilter] = useState<HistoryEstateFilter>(DEFAULT_FILTER)

  const historyCases = useMemo(
    () => workspace.cases.filter(isHistoryCase),
    [workspace.cases],
  )

  const filteredCases = useMemo(() => {
    const query = search.trim().toLowerCase()

    return historyCases.filter((record) => {
      const disease = workspace.diseases.find(
        (item) => item.id === record.diagnosis.diseaseId,
      )

      const matchesSearch =
        !query ||
        record.id.toLowerCase().includes(query) ||
        record.divisionId.toLowerCase().includes(query) ||
        record.estateId.toLowerCase().includes(query) ||
        record.diagnosis.recordedBy.toLowerCase().includes(query) ||
        (disease?.name ?? record.diagnosis.diseaseId)
          .toLowerCase()
          .includes(query)

      const matchesStatus =
        statusFilter === DEFAULT_FILTER || record.status === statusFilter

      const matchesEstate =
        estateFilter === DEFAULT_FILTER || record.estateId === estateFilter

      return matchesSearch && matchesStatus && matchesEstate
    })
  }, [
    historyCases,
    workspace.diseases,
    search,
    statusFilter,
    estateFilter,
  ])

  const table = useTableSort(filteredCases, {
    caseId: (row) => row.id,
    division: (row) => row.divisionId,
    disease: (row) => {
      const match = workspace.diseases.find((d) => d.id === row.diagnosis.diseaseId)
      return match?.name ?? row.diagnosis.diseaseId
    },
    severity: (row) => row.diagnosis.severity,
    expert: (row) => row.diagnosis.recordedBy,
    diagnosedAt: (row) => row.diagnosis.recordedAt,
    status: (row) => row.status,
  })

  function resetFilters() {
    setSearch('')
    setStatusFilter(DEFAULT_FILTER)
    setEstateFilter(DEFAULT_FILTER)
  }

  return (
    <main className={styles.page}>
      <PageHeader
        title="Case History"
        subtitle="Review previously diagnosed and closed Cases."
      />

      <Card>
        <section className={styles.content}>
          <div className={sharedStyles.filterBar}>
            <SearchInput
              label="Search case history"
              placeholder="Search by Case ID, disease, expert, or division..."
              width={SEARCH_WIDTH}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <FilterSelect<HistoryStatusFilter>
              label="Status"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={setStatusFilter}
            />

            <FilterSelect<HistoryEstateFilter>
              label="Estate"
              value={estateFilter}
              options={ESTATE_OPTIONS}
              onChange={setEstateFilter}
            />

            <Button
              variant="ghost"
              icon="refresh"
              className={sharedStyles.resetButton}
              disabled={
                search === '' &&
                statusFilter === DEFAULT_FILTER &&
                estateFilter === DEFAULT_FILTER
              }
              onClick={resetFilters}
            >
              Reset
            </Button>
          </div>

          <DataTable<HistoryCase>
            caption="Case history"
            rows={table.rows}
            rowKey={(record) => record.id}
            sort={table.sort}
            onSort={table.onSort}
            onRowActivate={(record) => void navigate(casesPaths.case(record.id))}
            empty="No diagnosed or closed Cases match the selected filters."
            columns={[
              {
                id: 'caseId',
                header: 'Case',
                sortable: true,
                cell: (record) => (
                  <CaseIdLink to={casesPaths.case(record.id)}>
                    {record.id}
                  </CaseIdLink>
                ),
              },
              {
                id: 'division',
                header: 'Division',
                sortable: true,
                cell: (record) => record.divisionId,
              },
              {
                id: 'disease',
                header: 'Confirmed disease',
                sortable: true,
                cell: (record) => {
                  const disease = workspace.diseases.find(
                    (item) => item.id === record.diagnosis.diseaseId,
                  )

                  return (
                    <div className={styles.diseaseCell}>
                      <CaseIdLink to={casesPaths.disease(record.diagnosis.diseaseId)}>
                        {disease?.name ?? record.diagnosis.diseaseId}
                      </CaseIdLink>
                      <span>v{record.diagnosis.catalogVersion}</span>
                    </div>
                  )
                },
              },
              {
                id: 'severity',
                header: 'Severity',
                sortable: true,
                cell: (record) => (
                  <SeverityBadge severity={record.diagnosis.severity} />
                ),
              },
              {
                id: 'expert',
                header: 'Expert',
                sortable: true,
                cell: (record) => <CasePerson name={record.diagnosis.recordedBy} />,
              },
              {
                id: 'diagnosedAt',
                header: 'Diagnosed',
                sortable: true,
                cell: (record) => formatCaseDate(record.diagnosis.recordedAt),
              },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (record) => (
                  <CaseStatusBadge status={record.status} />
                ),
              },
            ]}
          />

          <p className={styles.resultCount}>
            Showing {filteredCases.length} of {historyCases.length} Cases
          </p>
        </section>
      </Card>
    </main>
  )
}
