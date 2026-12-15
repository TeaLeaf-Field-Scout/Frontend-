import { useId, useState } from 'react'
import {
  Badge, Banner, Button, Card, DataTable, DemoDataBadge, EmptyState,
  FilterSelect, PageHeader, SearchInput, Tabs, tabPanelProps,
} from '@/shared/components'
import {
  assignmentStatuses, formatAssignmentDueDate, pairKey, scopedAssignmentList,
  type AssignmentListFixture, type AssignmentStatus, type AssignmentType,
} from './assignmentListModel'
import styles from './AssignmentList.module.css'

const statuses = Object.keys(assignmentStatuses) as AssignmentStatus[]
const allOption = { value: '', label: 'All' } as const
const typeOptions = [
  allOption,
  { value: 'inspection', label: 'Inspection' },
  { value: 'task', label: 'Task' },
] as const

export function AssignmentList({ fixture }: { fixture: AssignmentListFixture }) {
  const tabId = useId()
  const [status, setStatus] = useState<AssignmentStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [type, setType] = useState<AssignmentType | ''>('')
  const [selectedDivision, setDivision] = useState('')
  const [selectedWorker, setWorker] = useState('')
  const { assignments, divisions, estates } = scopedAssignmentList(fixture)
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

  function resetFilters() {
    setSearch('')
    setType('')
    setDivision('')
    setWorker('')
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Fieldwork Assignments"
        subtitle={[...estates, `${assignments.length} ${assignments.length === 1 ? 'assignment' : 'assignments'}`].join(' · ')}
        actions={<DemoDataBadge />}
      />
      {restrictedDivisions.length > 0 && (
        <Banner tone="warning" title="Recorded Restricted Operations">
          {restrictedDivisions.map((item) => `${item.label} (${item.estateId})`).join(', ')}
        </Banner>
      )}
      <Tabs<AssignmentStatus | 'all'>
        label="Assignment status"
        idBase={tabId}
        value={status}
        onChange={setStatus}
        items={[
          { id: 'all', label: `All ${filtered.length}` },
          ...statuses.map((id) => ({ id, label: `${assignmentStatuses[id].label} ${counts.get(id) ?? 0}` })),
        ]}
      />
      <Card>
        <div className={styles.filters}>
          <SearchInput label="Search assignments" placeholder="Search by assignment ID or title" width="min(320px, 100%)"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <FilterSelect label="Type" value={type} onChange={setType} options={typeOptions} />
          <FilterSelect label="Division" value={division} onChange={setDivision} options={[
            allOption,
            ...divisions.map((item) => ({ value: item.key, label: `${item.label} (${item.estateId})` })),
          ]} />
          <FilterSelect label="Field worker" value={worker} onChange={setWorker} options={[
            allOption,
            ...Array.from(workerNames, ([value, label]) => ({ value, label })),
          ]} />
          <Button variant="ghost" icon="refresh" disabled={!search && !type && !division && !worker} onClick={resetFilters}>
            Reset filters
          </Button>
        </div>
        <div {...tabPanelProps(tabId, status)}>
          <DataTable
            caption="Fieldwork assignments"
            rows={rows}
            rowKey={(row) => pairKey(row) + JSON.stringify(row.id)}
            empty={assignments.length === 0
              ? <EmptyState title="No assignments available" message="There are no recorded assignments in this demo scope." />
              : <EmptyState title="No matching assignments" message="Change the status tab or filters." />}
            columns={[
              { id: 'assignment', header: 'Assignment', cell: (row) => row.id },
              { id: 'division', header: 'Division', cell: (row) => {
                const location = divisionByKey.get(pairKey(row))
                return (
                  <span className={styles.division}>
                    {location?.label ?? row.divisionId}
                    {location?.restricted && <Badge tone="danger">Restricted Operations</Badge>}
                  </span>
                )
              } },
              { id: 'worker', header: 'Field worker', cell: (row) => row.worker
                ? workerNames.get(JSON.stringify(row.worker.id)) : 'Not assigned' },
              { id: 'due', header: 'Due', cell: (row) => formatAssignmentDueDate(row.dueDate) },
              { id: 'status', header: 'Status', cell: (row) => {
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
