import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import {
  Button,
  DataTable,
  FilterSelect,
  PageHeader,
  SearchInput,
} from '@/shared/components'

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

import { useCasesWorkspace } from '../services/queries'

import styles from './styles/CaseHistoryPage.module.css'

type HistoryStatusFilter = 'all' | 'diagnosed' | 'closed'
type HistoryEstateFilter = 'all' | 'EST-001' | 'EST-002'

type HistoryCase = CaseRecord & {
  diagnosis: CaseDiagnosis
}

const DEFAULT_FILTER = 'all' as const

const STATUS_OPTIONS = [
  { value: DEFAULT_FILTER, label: 'All statuses' },
  { value: 'diagnosed', label: 'Diagnosed' },
  { value: 'closed', label: 'Closed' },
] as const

const ESTATE_OPTIONS = [
  { value: DEFAULT_FILTER, label: 'All estates' },
  { value: 'EST-001', label: 'EST-001' },
  { value: 'EST-002', label: 'EST-002' },
] as const

/** Type guard matching finalized cases (diagnosed or closed) with an official diagnosis. */
function isHistoryCase(record: CaseRecord): record is HistoryCase {
  return (
    (record.status === 'diagnosed' || record.status === 'closed') &&
    record.diagnosis !== undefined
  )
}

/**
 * CASE-09: Case History.
 * Displays diagnosed and closed Cases with search and workflow filters.
 */
export function CaseHistoryPage() {
  const workspaceQuery = useCasesWorkspace()

  return (
    <CasesQueryBoundary query={workspaceQuery} label="case history">
      {(workspace) => <CaseHistoryContent workspace={workspace} />}
    </CasesQueryBoundary>
  )
}

function CaseHistoryContent({
  workspace,
}: {
  workspace: CasesWorkspace
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] =
    useState<HistoryStatusFilter>('all')
  const [estateFilter, setEstateFilter] =
    useState<HistoryEstateFilter>('all')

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
        (disease?.name ?? record.diagnosis.diseaseId)
          .toLowerCase()
          .includes(query)

      const matchesStatus =
        statusFilter === 'all' || record.status === statusFilter

      const matchesEstate =
        estateFilter === 'all' || record.estateId === estateFilter

      return matchesSearch && matchesStatus && matchesEstate
    })
  }, [
    historyCases,
    workspace.diseases,
    search,
    statusFilter,
    estateFilter,
  ])

  function resetFilters() {
    setSearch('')
    setStatusFilter('all')
    setEstateFilter('all')
  }

  return (
    <main className={styles.page}>
      <PageHeader
        title="Case History"
        subtitle="Review previously diagnosed and closed Cases."
      />

      <section className={styles.content}>
        <div className={styles.toolbar}>
          <SearchInput
            label="Search case history"
            placeholder="Search by Case ID, disease or division..."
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

          <Button variant="secondary" onClick={resetFilters}>
            Reset
          </Button>
        </div>

        <DataTable<HistoryCase>
          caption="Case history"
          rows={filteredCases}
          rowKey={(record) => record.id}
          empty="No diagnosed or closed Cases match the selected filters."
          columns={[
            {
              id: 'caseId',
              header: 'Case ID',
              cell: (record) => (
                <Link to={casesPaths.case(record.id)}>
                  {record.id}
                </Link>
              ),
            },
            {
              id: 'division',
              header: 'Division',
              cell: (record) => record.divisionId,
            },
            {
              id: 'disease',
              header: 'Confirmed Disease',
              cell: (record) => {
                const disease = workspace.diseases.find(
                  (item) => item.id === record.diagnosis.diseaseId,
                )

                return (
                  <div className={styles.diseaseCell}>
                    <Link to={casesPaths.disease(record.diagnosis.diseaseId)}>
                      {disease?.name ?? record.diagnosis.diseaseId}
                    </Link>

                    <span>
                      v{record.diagnosis.catalogVersion}
                    </span>
                  </div>
                )
              },
            },
            {
              id: 'severity',
              header: 'Severity',
              cell: (record) => (
                <SeverityBadge severity={record.diagnosis.severity} />
              ),
            },
            {
              id: 'diagnosedAt',
              header: 'Diagnosed',
              cell: (record) => formatCaseDate(record.diagnosis.recordedAt),
            },
            {
              id: 'status',
              header: 'Status',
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
    </main>
  )
}