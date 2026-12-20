import { useId, useState, type ReactNode } from 'react'
import {
  Badge, Banner, Button, Card, DataTable, EmptyState,
  FilterSelect, PageHeader, SearchInput, Tabs, tabPanelProps,
} from '@/shared/components'
import {
  assignmentStatuses, defaultAssignmentListFilters, formatAssignmentDueDate, pairKey, scopedAssignmentList,
  type AssignmentListFilters, type AssignmentListFixture, type AssignmentStatus,
} from './assignmentListModel'
import styles from './AssignmentList.module.css'

const statuses = Object.keys(assignmentStatuses) as AssignmentStatus[]
const allOption = { value: '', label: 'All' } as const
const typeOptions = [
  allOption,
  { value: 'inspection', label: 'Inspection' },
  { value: 'task', label: 'Task' },
] as const

export function AssignmentList({ fixture, navigation }: {
  fixture: AssignmentListFixture
  navigation?: {
    filters: AssignmentListFilters
    onFiltersChange: (filters: AssignmentListFilters) => void
    renderAssignment: (id: string, filters: AssignmentListFilters) => ReactNode
    renderDraftAction?: (filters: AssignmentListFilters) => ReactNode
  }
}) {
  const tabId = useId()
  const [localFilters, setLocalFilters] = useState(defaultAssignmentListFilters)
  const { status, search, type, division: selectedDivision, worker: selectedWorker } = navigation?.filters ?? localFilters
  const { assignments: scoped, divisions, estates } = scopedAssignmentList(fixture)
  const assignments = scoped.map((record, index) => ({ ...record, rowKey: String(index) }))
  const divisionByKey = new Map(divisions.map((division) => [division.key, division]))
  const restrictedDivisions = divisions.filter((division) => division.restricted)
  const workerNames = new Map<string, string>()
  for (const { worker } of assignments) {
    if (worker) {
      const key = JSON.stringify(worker.id)
      workerNames.set(key, worker.name?.trim() || workerNames.get(key) || worker.id)
    }
  }

  const division = divisionByKey.has(selectedDivision) ? selectedDivision : ''
  const worker = workerNames.has(selectedWorker) ? selectedWorker : ''
  const filters = { status, search, type, division, worker }
  const term = search.trim().toLowerCase()
  const filtered = assignments.filter((row) =>
    (!term || row.id.toLowerCase().includes(term) || row.title.toLowerCase().includes(term)) &&
    (!type || (row.type ?? 'inspection') === type) &&
    (!division || pairKey(row) === division) &&
    (!worker || (row.worker && JSON.stringify(row.worker.id) === worker)),
  )
  const rows = status === 'all' ? filtered : filtered.filter((row) => row.status === status)
  const counts = new Map<AssignmentStatus, number>()
  for (const row of filtered) counts.set(row.status, (counts.get(row.status) ?? 0) + 1)

  function updateFilters(update: Partial<AssignmentListFilters>) {
    const next = { ...filters, ...update }
    if (navigation) navigation.onFiltersChange(next)
    else setLocalFilters(next)
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Fieldwork Assignments"
        subtitle={[...estates, `${assignments.length} ${assignments.length === 1 ? 'assignment' : 'assignments'}`].join(' · ')}
        actions={navigation?.renderDraftAction?.(filters)}
      />
      <p className={styles.previewNote}>Draft creation and editing use synthetic options. Changes are temporary. No assignments are saved or dispatched.</p>
      {restrictedDivisions.length > 0 && (
        <Banner tone="warning">
          <div className={styles.restrictionContent}>
            <strong>Recorded Restricted Operations</strong>
            <span>{restrictedDivisions.map((item) => `${item.label} (${item.estateId})`).join(', ')}</span>
            <span>Enforcement is unavailable in this preview.</span>
          </div>
        </Banner>
      )}
      <div className={styles.statusTabs}>
        <Tabs<AssignmentStatus | 'all'>
          label="Assignment status"
          idBase={tabId}
          value={status}
          onChange={(status) => updateFilters({ status })}
          items={[
            { id: 'all', label: `All ${filtered.length}` },
            ...statuses.map((id) => ({ id, label: `${assignmentStatuses[id].label} ${counts.get(id) ?? 0}` })),
          ]}
        />
      </div>
      <Card className={styles.tableCard}>
        <div className={styles.filters}>
          <SearchInput label="Search assignments" placeholder="Search by assignment ID or title" width="min(320px, 100%)"
            value={search} onChange={(event) => updateFilters({ search: event.target.value })} />
          <FilterSelect label="Type" value={type} onChange={(type) => updateFilters({ type })} options={typeOptions} />
          <FilterSelect label="Division" value={division} onChange={(division) => updateFilters({ division })} options={[
            allOption,
            ...divisions.map((item) => ({ value: item.key, label: `${item.label} (${item.estateId})` })),
          ]} />
          <FilterSelect label="Field worker" value={worker} onChange={(worker) => updateFilters({ worker })} options={[
            allOption,
            ...Array.from(workerNames, ([value, label]) => ({ value, label })),
          ]} />
          <Button variant="ghost" icon="refresh" disabled={!search && !type && !division && !worker}
            onClick={() => updateFilters({ ...defaultAssignmentListFilters, status })}>
            Reset filters
          </Button>
        </div>
        <div {...tabPanelProps(tabId, status)}>
          <DataTable
            caption="Fieldwork assignments"
            rows={rows}
            rowKey={(row) => row.rowKey}
            empty={assignments.length === 0
              ? <EmptyState title="No assignments available" message="There are no recorded assignments in this demo scope." />
              : <EmptyState title="No matching assignments" message="Change the status tab or filters." />}
            columns={[
              { id: 'assignment', header: 'Assignment', width: '30%', cell: (row) => (
                <div className={styles.assignmentCell}>
                  <span>{navigation?.renderAssignment(row.id, filters) ?? row.id}</span>
                  <span className={styles.assignmentTitle}>{row.title}</span>
                </div>
              ) },
              { id: 'division', header: 'Division', width: '24%', cell: (row) => {
                const location = divisionByKey.get(pairKey(row))
                return (
                  <span className={styles.division}>
                    {location?.label ?? row.divisionId}
                    {location?.restricted && <Badge tone="danger">Restricted Operations</Badge>}
                  </span>
                )
              } },
              { id: 'worker', header: 'Field worker', width: '18%', cell: (row) => row.worker
                ? workerNames.get(JSON.stringify(row.worker.id)) : 'Not assigned' },
              { id: 'due', header: 'Due', width: '14%', cell: (row) => <span className={styles.dueDate}>{formatAssignmentDueDate(row.dueDate)}</span> },
              { id: 'status', header: 'Status', width: '14%', cell: (row) => {
                const recorded = assignmentStatuses[row.status]
                return <Badge tone={recorded.tone}>{recorded.label}</Badge>
              } },
            ]}
          />
        </div>
      </Card>
    </div>
  )
}
