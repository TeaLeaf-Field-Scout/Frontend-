import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  Badge,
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
  useToast,
  type DataTableColumn,
  type FilterOption,
} from '@/shared/components'
import type { CaseStatus } from '../../domain/models'
import { CaseStatusBadge, CasesQueryBoundary } from '../components/badges'
import sharedStyles from '../components/cases.module.css'
import { casesErrorText, casesPaths, formatCaseDate } from '../components/format'
import { CaseIdLink, CasePerson } from '../components/parts'
import { useCasesActions, useCasesWorkspace } from '../services/queries'

const PAGE_SIZE = 15
const INITIAL_PAGE = 1
const SEARCH_DEBOUNCE_MS = 200
const SEARCH_WIDTH = 420
const DEFAULT_FILTER = 'all' as const
const EXPORT_KIND = 'assigned' as const
const TAB_PARAM = 'tab'
const PENDING_LINK_STATUS = 'pending_link' as const
const PENDING_REFERRAL_STATUS = 'pending_case_link' as const
const DEFAULT_REFERRED_BY = 'Supervisor'
const NOT_RECORDED_LABEL = 'Not recorded'

type StatusTab = typeof DEFAULT_FILTER | CaseStatus | typeof PENDING_LINK_STATUS
type EstateFilter = typeof DEFAULT_FILTER | 'EST-001' | 'EST-002'

const VALID_TABS: readonly StatusTab[] = [
  DEFAULT_FILTER,
  'awaiting_diagnosis',
  'diagnosed',
  PENDING_LINK_STATUS,
  'closed',
]

interface AssignedRow {
  readonly key: string
  readonly displayId: string
  readonly targetPath: string
  readonly observationId: string
  readonly referralId: string
  readonly estateId: string
  readonly divisionId: string
  readonly diseaseId: string
  readonly diseaseLabel: string
  readonly referredBy: string
  readonly referredAt: string
  readonly status: CaseStatus | typeof PENDING_LINK_STATUS
}

interface SortState {
  readonly columnId: string
  readonly direction: 'ascending' | 'descending'
}

const DEFAULT_SORT: SortState = {
  columnId: 'id',
  direction: 'ascending',
}

const ESTATE_OPTIONS: readonly FilterOption<EstateFilter>[] = [
  { value: DEFAULT_FILTER, label: 'All estates' },
  { value: 'EST-001', label: 'EST-001' },
  { value: 'EST-002', label: 'EST-002' },
]

/** Extracts the sortable string value for a given assigned row and table column. */
function sortValue(row: AssignedRow, columnId: string): string {
  switch (columnId) {
    case 'observation':
      return row.observationId
    case 'division':
      return row.divisionId
    case 'disease':
      return row.diseaseLabel
    case 'referredBy':
      return row.referredBy
    case 'referredAt':
      return row.referredAt
    case 'status':
      return row.status
    default:
      return row.displayId
  }
}

/**
 * CASE-02: Assigned Cases.
 * Provides status tabs (including Pending link), debounced search, estate and disease filters,
 * sortable columns, and pagination.
 */
export function AssignedCasesPage() {
  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Assigned Cases' },
  ])
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const workspaceQuery = useCasesWorkspace()
  const { exportList } = useCasesActions()
  const toast = useToast()

  const rawTab = (params.get(TAB_PARAM) ?? DEFAULT_FILTER) as StatusTab
  const activeTab: StatusTab = VALID_TABS.includes(rawTab) ? rawTab : DEFAULT_FILTER

  const [searchText, setSearchText] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [estateFilter, setEstateFilter] = useState<EstateFilter>(DEFAULT_FILTER)
  const [diseaseFilter, setDiseaseFilter] = useState<string>(DEFAULT_FILTER)
  const [page, setPage] = useState(INITIAL_PAGE)
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText)
      setPage(INITIAL_PAGE)
    }, SEARCH_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [searchText])

  function setTab(nextTab: StatusTab) {
    setPage(INITIAL_PAGE)
    const nextParams = new URLSearchParams(params)
    if (nextTab === DEFAULT_FILTER) nextParams.delete(TAB_PARAM)
    else nextParams.set(TAB_PARAM, nextTab)
    setParams(nextParams, { replace: true })
  }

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
    setEstateFilter(DEFAULT_FILTER)
    setDiseaseFilter(DEFAULT_FILTER)
    setTab(DEFAULT_FILTER)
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

  return (
    <CasesQueryBoundary query={workspaceQuery} label="assigned cases">
      {(workspace) => {
        const diseaseNameById = new Map(
          workspace.diseases.map((disease) => [disease.id, disease.name]),
        )

        const pendingReferrals = workspace.pendingReferrals.filter(
          (referral) => referral.status === PENDING_REFERRAL_STATUS,
        )

        const caseRows: AssignedRow[] = workspace.cases.map((record) => {
          const diseaseId = record.diagnosis?.diseaseId ?? record.suspectedDiseaseId ?? ''
          const diseaseName = diseaseId ? diseaseNameById.get(diseaseId) : undefined

          return {
            key: record.id,
            displayId: record.id,
            targetPath: casesPaths.case(record.id),
            observationId: record.observationId,
            referralId: record.referralId,
            estateId: record.estateId,
            divisionId: record.divisionId,
            diseaseId,
            diseaseLabel: diseaseName
              ? `${diseaseName} (${diseaseId})`
              : (diseaseId || NOT_RECORDED_LABEL),
            referredBy: record.timeline[0]?.actorId ?? DEFAULT_REFERRED_BY,
            referredAt: record.timeline[0]?.occurredAt ?? '',
            status: record.status,
          }
        })

        const pendingRows: AssignedRow[] = pendingReferrals.map((referral) => {
          const diseaseId = referral.suspectedDiseaseId ?? ''
          const diseaseName = diseaseId ? diseaseNameById.get(diseaseId) : undefined

          return {
            key: referral.referralId,
            displayId: referral.referralId,
            targetPath: casesPaths.referral(referral.referralId),
            observationId: referral.observationId,
            referralId: referral.referralId,
            estateId: referral.estateId,
            divisionId: referral.divisionId,
            diseaseId,
            diseaseLabel: diseaseName
              ? `${diseaseName} (${diseaseId})`
              : (diseaseId || NOT_RECORDED_LABEL),
            referredBy: DEFAULT_REFERRED_BY,
            referredAt: referral.submittedAt,
            status: PENDING_LINK_STATUS,
          }
        })

        const allRows = [...caseRows, ...pendingRows]

        const counts = {
          all: allRows.length,
          awaiting_diagnosis: caseRows.filter((r) => r.status === 'awaiting_diagnosis').length,
          diagnosed: caseRows.filter((r) => r.status === 'diagnosed').length,
          pending_link: pendingRows.length,
          closed: caseRows.filter((r) => r.status === 'closed').length,
        }

        const diseaseOptions: readonly FilterOption<string>[] = [
          { value: DEFAULT_FILTER, label: 'All diseases' },
          ...workspace.diseases.map((disease) => ({
            value: disease.id,
            label: `${disease.name} (${disease.code})`,
          })),
        ]

        const filteredRows = allRows.filter((row) => {
          const search = debouncedSearch.trim().toLowerCase()

          const matchesSearch =
            search.length === 0 ||
            [
              row.displayId,
              row.referralId,
              row.observationId,
              row.estateId,
              row.divisionId,
              row.diseaseLabel,
              row.referredBy,
            ].some((value) => value.toLowerCase().includes(search))

          const matchesStatus =
            activeTab === DEFAULT_FILTER || row.status === activeTab

          const matchesEstate =
            estateFilter === DEFAULT_FILTER || row.estateId === estateFilter

          const matchesDisease =
            diseaseFilter === DEFAULT_FILTER || row.diseaseId === diseaseFilter

          return matchesSearch && matchesStatus && matchesEstate && matchesDisease
        })

        const sortedRows = [...filteredRows].sort((left, right) => {
          const comparison = sortValue(left, sort.columnId).localeCompare(
            sortValue(right, sort.columnId),
            undefined,
            { numeric: true, sensitivity: 'base' },
          )

          return sort.direction === 'ascending' ? comparison : -comparison
        })

        const totalPages = Math.max(INITIAL_PAGE, Math.ceil(sortedRows.length / PAGE_SIZE))
        const currentPage = Math.min(page, totalPages)
        const visibleRows = sortedRows.slice(
          (currentPage - 1) * PAGE_SIZE,
          currentPage * PAGE_SIZE,
        )
        const filtersActive =
          searchText !== '' ||
          activeTab !== DEFAULT_FILTER ||
          estateFilter !== DEFAULT_FILTER ||
          diseaseFilter !== DEFAULT_FILTER

        const columns: readonly DataTableColumn<AssignedRow>[] = [
          {
            id: 'id',
            header: 'Case ID',
            sortable: true,
            cell: (row) => (
              <CaseIdLink to={row.targetPath}>{row.displayId}</CaseIdLink>
            ),
          },
          {
            id: 'observation',
            header: 'Observation',
            sortable: true,
            cell: (row) => `${row.observationId} · ${row.referralId}`,
          },
          {
            id: 'division',
            header: 'Division',
            sortable: true,
            cell: (row) => `${row.divisionId} (${row.estateId})`,
          },
          {
            id: 'disease',
            header: 'Disease',
            sortable: true,
            cell: (row) => row.diseaseLabel,
          },
          {
            id: 'referredBy',
            header: 'Referred by',
            sortable: true,
            cell: (row) => <CasePerson name={row.referredBy} />,
          },
          {
            id: 'referredAt',
            header: 'Referred',
            sortable: true,
            cell: (row) => (row.referredAt ? formatCaseDate(row.referredAt) : NOT_RECORDED_LABEL),
          },
          {
            id: 'status',
            header: 'Status',
            sortable: true,
            cell: (row) =>
              row.status === PENDING_LINK_STATUS ? (
                <Badge tone="info">Pending link</Badge>
              ) : (
                <CaseStatusBadge status={row.status} />
              ),
          },
          {
            id: 'action',
            header: 'Action',
            align: 'end',
            cell: (row) => (
              <Link
                className={sharedStyles.idLink}
                to={row.targetPath}
                onClick={(event) => event.stopPropagation()}
              >
                {row.status === PENDING_LINK_STATUS ? 'Link →' : 'Open →'}
              </Link>
            ),
          },
        ]

        return (
          <main className={sharedStyles.page}>
            <PageHeader
              title="Assigned Cases"
              subtitle={`${allRows.length} cases in your scope`}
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

            <Tabs<StatusTab>
              label="Case status"
              value={activeTab}
              onChange={setTab}
              items={[
                { id: 'all', label: 'All', count: counts.all },
                { id: 'awaiting_diagnosis', label: 'Awaiting diagnosis', count: counts.awaiting_diagnosis },
                { id: 'diagnosed', label: 'Diagnosed', count: counts.diagnosed },
                { id: 'pending_link', label: 'Pending link', count: counts.pending_link },
                { id: 'closed', label: 'Closed', count: counts.closed },
              ]}
            />

            <Card>
              <div className={sharedStyles.filterBar}>
                <SearchInput
                  label="Search assigned cases"
                  placeholder="Search by Case ID, observation, disease, or division..."
                  width={SEARCH_WIDTH}
                  value={searchText}
                  onChange={(event) => setSearchText(event.currentTarget.value)}
                />

                <FilterSelect<EstateFilter>
                  label="Estate"
                  value={estateFilter}
                  options={ESTATE_OPTIONS}
                  onChange={(value) => {
                    setEstateFilter(value)
                    setPage(INITIAL_PAGE)
                  }}
                />

                <FilterSelect<string>
                  label="Disease"
                  value={diseaseFilter}
                  options={diseaseOptions}
                  onChange={(value) => {
                    setDiseaseFilter(value)
                    setPage(INITIAL_PAGE)
                  }}
                />

                <Button
                  variant="ghost"
                  icon="refresh"
                  className={sharedStyles.resetButton}
                  disabled={!filtersActive}
                  onClick={resetFilters}
                >
                  Reset filters
                </Button>
              </div>

              <DataTable<AssignedRow>
                caption="Assigned cases"
                rows={visibleRows}
                rowKey={(row) => row.key}
                sort={sort}
                onSort={handleSort}
                onRowActivate={(row) => void navigate(row.targetPath)}
                empty={(
                  <EmptyState
                    title="No matching cases"
                    message="Clear your search or filters to view all assigned cases."
                    icon="search"
                  />
                )}
                columns={columns}
              />

              {sortedRows.length > 0 && (
                <Pagination
                  page={currentPage}
                  pageSize={PAGE_SIZE}
                  total={sortedRows.length}
                  onPageChange={setPage}
                  itemLabel="cases"
                />
              )}
            </Card>
          </main>
        )
      }}
    </CasesQueryBoundary>
  )
}
