import { useEffect, useState } from 'react'
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  FilterSelect,
  PageHeader,
  SearchInput,
  useToast,
  type DataTableColumn,
  type FilterOption,
} from '@/shared/components'
import type { CaseRecord, CaseStatus } from '../../domain/models'
import { CaseStatusBadge, CasesQueryBoundary } from '../components/badges'
import sharedStyles from '../components/cases.module.css'
import { casesErrorText, casesPaths } from '../components/format'
import { CaseIdLink } from '../components/parts'
import { useCasesActions, useCasesWorkspace } from '../services/queries'
import styles from './styles/AssignedCasesPage.module.css'

const PAGE_SIZE = 15
const INITIAL_PAGE = 1
const SEARCH_DEBOUNCE_MS = 200
const SEARCH_WIDTH = 420
const DEFAULT_FILTER = 'all' as const
const EXPORT_KIND = 'assigned' as const

type StatusFilter = typeof DEFAULT_FILTER | CaseStatus
type EstateFilter = typeof DEFAULT_FILTER | 'EST-001' | 'EST-002'

interface SortState {
  readonly columnId: string
  readonly direction: 'ascending' | 'descending'
}

const DEFAULT_SORT: SortState = {
  columnId: 'id',
  direction: 'ascending',
}

const STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: DEFAULT_FILTER, label: 'All statuses' },
  { value: 'awaiting_diagnosis', label: 'Awaiting diagnosis' },
  { value: 'diagnosed', label: 'Diagnosed' },
  { value: 'closed', label: 'Closed' },
]

const ESTATE_OPTIONS: readonly FilterOption<EstateFilter>[] = [
  { value: DEFAULT_FILTER, label: 'All estates' },
  { value: 'EST-001', label: 'Estate 001' },
  { value: 'EST-002', label: 'Estate 002' },
]

/** Extracts the sortable string value for a given case record and table column. */
function sortValue(record: CaseRecord, columnId: string): string {
  switch (columnId) {
    case 'observation':
      return String(record.observationId)
    case 'estate':
      return String(record.estateId)
    case 'division':
      return String(record.divisionId)
    case 'status':
      return record.status
    case 'created':
      return String(record.timeline[0]?.occurredAt ?? '')
    default:
      return String(record.id)
  }
}

/**
 * CASE-02: Assigned Cases.
 * Supports debounced search, status and estate filters, sorting, pagination, and export.
 */
export function AssignedCasesPage() {
  const workspaceQuery = useCasesWorkspace()
  const { exportList } = useCasesActions()
  const toast = useToast()

  const [searchText, setSearchText] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(DEFAULT_FILTER)
  const [estateFilter, setEstateFilter] = useState<EstateFilter>(DEFAULT_FILTER)
  const [page, setPage] = useState(INITIAL_PAGE)
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText)
      setPage(INITIAL_PAGE)
    }, SEARCH_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [searchText])

  async function handleExport() {
    try {
      const result = await exportList.mutateAsync(EXPORT_KIND)

      toast.show({
        tone: 'success',
        title: 'Assigned cases export prepared',
        message: result.simulated
          ? 'This is a demonstration export. Backend export will be connected later.'
          : 'The export request was completed.',
      })
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Export failed',
        message: casesErrorText(error),
      })
    }
  }

  function resetFilters() {
    setSearchText('')
    setDebouncedSearch('')
    setStatusFilter(DEFAULT_FILTER)
    setEstateFilter(DEFAULT_FILTER)
    setPage(INITIAL_PAGE)
  }

  function handleSort(columnId: string) {
    setSort((current) => ({
      columnId,
      direction:
        current.columnId === columnId && current.direction === 'ascending'
          ? 'descending'
          : 'ascending',
    }))
  }

  const columns: readonly DataTableColumn<CaseRecord>[] = [
    {
      id: 'id',
      header: 'Case ID',
      sortable: true,
      cell: (record) => (
        <CaseIdLink to={casesPaths.case(record.id)}>
          {record.id}
        </CaseIdLink>
      ),
    },
    {
      id: 'observation',
      header: 'Observation',
      sortable: true,
      cell: (record) => record.observationId,
    },
    {
      id: 'estate',
      header: 'Estate',
      sortable: true,
      cell: (record) => record.estateId,
    },
    {
      id: 'division',
      header: 'Division',
      sortable: true,
      cell: (record) => record.divisionId,
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (record) => <CaseStatusBadge status={record.status} />,
    },
  ]

  return (
    <CasesQueryBoundary query={workspaceQuery} label="assigned cases">
      {(workspace) => {
        const filteredCases = workspace.cases.filter((record) => {
          const search = debouncedSearch.trim().toLowerCase()

          const matchesSearch =
            search.length === 0 ||
            [
              record.id,
              record.referralId,
              record.observationId,
              record.estateId,
              record.divisionId,
            ].some((value) => String(value).toLowerCase().includes(search))

          const matchesStatus =
            statusFilter === DEFAULT_FILTER || record.status === statusFilter

          const matchesEstate =
            estateFilter === DEFAULT_FILTER || String(record.estateId) === estateFilter

          return matchesSearch && matchesStatus && matchesEstate
        })

        const sortedCases = [...filteredCases].sort((left, right) => {
          const comparison = sortValue(left, sort.columnId).localeCompare(
            sortValue(right, sort.columnId),
            undefined,
            { numeric: true, sensitivity: 'base' },
          )

          return sort.direction === 'ascending' ? comparison : -comparison
        })

        const totalPages = Math.max(INITIAL_PAGE, Math.ceil(sortedCases.length / PAGE_SIZE))
        const currentPage = Math.min(page, totalPages)
        const visibleCases = sortedCases.slice(
          (currentPage - 1) * PAGE_SIZE,
          currentPage * PAGE_SIZE,
        )

        return (
          <main className={sharedStyles.page}>
            <PageHeader
              title="Assigned Cases"
              subtitle="Review and manage cases assigned to you."
              actions={(
                <Button
                  variant="secondary"
                  icon="download"
                  loading={exportList.isPending}
                  onClick={() => void handleExport()}
                >
                  Export
                </Button>
              )}
            />

            <Card title="Case records">
              <div className={styles.filterToolbar}>
                <SearchInput
                  label="Search assigned cases"
                  placeholder="Search by case, observation or estate..."
                  width={SEARCH_WIDTH}
                  value={searchText}
                  onChange={(event) => setSearchText(event.currentTarget.value)}
                />

                <FilterSelect
                  label="Status"
                  value={statusFilter}
                  options={STATUS_OPTIONS}
                  onChange={(value) => {
                    setStatusFilter(value)
                    setPage(INITIAL_PAGE)
                  }}
                />

                <FilterSelect
                  label="Estate"
                  value={estateFilter}
                  options={ESTATE_OPTIONS}
                  onChange={(value) => {
                    setEstateFilter(value)
                    setPage(INITIAL_PAGE)
                  }}
                />

                <Button
                  variant="ghost"
                  disabled={
                    searchText.length === 0 &&
                    statusFilter === DEFAULT_FILTER &&
                    estateFilter === DEFAULT_FILTER
                  }
                  onClick={resetFilters}
                >
                  Reset filters
                </Button>
              </div>

              <div className={styles.resultSummary}>
                Showing {visibleCases.length} of {filteredCases.length} cases
              </div>

              <DataTable
                caption="Assigned Cases"
                columns={columns}
                rows={visibleCases}
                rowKey={(record) => String(record.id)}
                sort={sort}
                onSort={handleSort}
                empty={(
                  <EmptyState
                    title="No cases found"
                    message="Try changing your search or filters."
                    icon="search"
                  />
                )}
              />

              <div className={styles.pagination}>
                <span>
                  Page {currentPage} of {totalPages}
                </span>

                <div className={styles.paginationActions}>
                  <Button
                    variant="secondary"
                    disabled={currentPage <= INITIAL_PAGE}
                    onClick={() => setPage((value) => Math.max(INITIAL_PAGE, value - 1))}
                  >
                    Previous
                  </Button>

                  <Button
                    variant="secondary"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </Card>
          </main>
        )
      }}
    </CasesQueryBoundary>
  )
}
