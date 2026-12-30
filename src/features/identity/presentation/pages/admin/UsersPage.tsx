import {useViewer} from '../../services/queries'
import {AssignedScope} from './LivePanels'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  Badge,
  ActionMenu,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  FilterSelect,
  PageHeader,
  Pagination,
  SearchInput,
  usePageBreadcrumbs,
} from '@/shared/components'
import { useDebouncedValue, useTableSort } from '@/shared/hooks'
import { ROLE_LABELS, USER_ROLES, type UserRole } from '@/shared/types'
import { cx } from '@/shared/utilities/classNames'
import { paginate } from '@/shared/utilities/pagination'
import type { IdentityUser } from '../../../domain/models'
import { shortEstateName } from '../../../domain/scope'
import { PersonCell, RoleBadge, StatusBadge } from '../../components/common'
import { scopeLabel, useDemoWording, useExportAction, userPath } from '../../components/helpers'
import { useDivisions, useEstates, useUsers } from '../../services/queries'
import styles from '../../components/identity.module.css'

const PAGE_SIZE = 15

/** ID-03 "Role" filter, in the order of the design. */
const ROLE_FILTER_ORDER: UserRole[] = ['ADMINISTRATOR', 'SUPERVISOR', 'DISEASE_EXPERT', 'FIELD_WORKER', 'REPORTING_USER']

type StatusFilter = 'all' | DirectoryEntry['status']

/** ID-03 User Management (Figma 15:2). */
import { useQuery } from '@tanstack/react-query'
import type { DirectoryEntry } from '../../../infrastructure/liveManagement'
import { useIdentityServices as useLiveServices } from '../../services/identityServices'
export function UsersPage() {
  const { live } = useLiveServices()
  const { key, profile: viewer, editRestriction } = useViewer()
 const scopeAccess=viewer.isSuccess && viewer.data.permissions.includes('identity.organization.manage')

  usePageBreadcrumbs([{ label: 'Administration', to: '/admin' }, { label: 'Users' }])
  const preview = useUsers(!live)
  const estates = useEstates(!live || scopeAccess)
  const divisions = useDivisions(!live)
  const { demoWord } = useDemoWording()
  const exportAction = useExportAction('users')
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [params] = useSearchParams()
  // "?role=" and "?status=" open the list pre-filtered (Dashboard links).
  const [role, setRole] = useState<UserRole | 'all'>(() => {
    const requested = params.get('role')
    return USER_ROLES.find((item) => item === requested) ?? 'all'
  })
  const [estate, setEstate] = useState('all')
  const [status, setStatus] = useState<StatusFilter>(() => {
    const requested = params.get('status')
    return requested === 'active' || requested === 'all' || requested === 'inactive'||(live && (requested==='pending'||requested==='suspended'||requested==='deactivated')) ? requested : live ? 'all' : 'active'
  })
  const [page, setPage] = useState(1)
  const term = useDebouncedValue(search.trim().toLowerCase(), 200)

  const estateOfDivision = useMemo(
    () => new Map((divisions.data ?? []).map((division) => [division.id, division.estateId])),
    [divisions.data],
  )

  const filtered = useMemo(() => {
    return (preview.data ?? []).filter((user) => {
      if (role !== 'all' && user.role !== role) return false
      if (status !== 'all' && user.status !== status) return false
      if (estate !== 'all') {
        const inEstate =
          user.role === 'ADMINISTRATOR' ||
          user.estateIds.includes(estate) ||
          user.divisionIds.some((id) => estateOfDivision.get(id) === estate)
        if (!inEstate) return false
      }
      if (term) {
        const haystack = `${user.fullName} ${user.email} ${user.id}`.toLowerCase()
        if (!haystack.includes(term)) return false
      }
      return true
    })
  }, [preview.data, role, status, estate, term, estateOfDivision])

  const filtersActive = search !== '' || role !== 'all' || estate !== 'all' || status !== (live ? 'all' : 'active')
  const table = useTableSort(filtered, { user: (user) => user.fullName, id: (user) => user.id, role: (user) => ROLE_LABELS[user.role], status: (user) => user.status })
  const searchParams = new URLSearchParams({
    page: String(page), pageSize: String(PAGE_SIZE),
    ...(term ? { search: term } : {}), ...(role !== 'all' ? { role } : {}),
    ...(status !== 'all' ? { status } : {}),
    ...(estate!=='all'?{estateId:estate}:{}),
    sort: table.sort?.columnId === 'id' ? 'companyUserId' : table.sort?.columnId === 'user' ? 'fullName' : table.sort?.columnId ?? 'fullName',
    direction: table.sort?.direction === 'descending' ? 'desc' : 'asc',
  }).toString()
  const directory = useQuery({ queryKey: [...key, 'directory', searchParams], enabled: !!live,
    queryFn: () => live!.directory(searchParams) })
  const users = live ? directory : preview
  const total = live ? directory.data?.total ?? 0 : filtered.length
  const pageRows = live ? directory.data?.items ?? [] : paginate(table.rows, page, PAGE_SIZE)
  const estateCount = estates.data?.length
  const divisionCount = divisions.data?.length

  function resetFilters() {
    setSearch('')
    setRole('all')
    setEstate('all')
    setStatus(live ? 'all' : 'active')
    setPage(1)
  }

  const withReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  return (
    <div className={styles.workspace}>
      <PageHeader
        title="User Management"
        subtitle={
          live ? (directory.data ? total + (total === 1 ? ' matching account' : ' matching accounts') : "Accounts, roles and scope") : preview.data
            ? `${preview.data.length} ${demoWord}accounts across ${estateCount ?? '…'} estates and ${divisionCount ?? '…'} divisions`
            : 'Accounts, roles and scope'
        }
        actions={
          <>
            {!live && <Button variant="secondary" icon="download" onClick={exportAction.run} loading={exportAction.pending}>
              Export
            </Button>}
            <ButtonLink to="/admin/users/new" icon="plus">
              Create user
            </ButtonLink>
          </>
        }
      />
      <Card>
        <div className={styles.filterBar}>
          <SearchInput
            label="Search users"
            placeholder="Search by name, email or user ID"
            width={360}
            value={search}
            onChange={(event) => withReset(setSearch)(event.target.value)}
          />
          <FilterSelect<UserRole | 'all'>
            label="Role"
            value={role}
            onChange={withReset(setRole)}
            options={[
              { value: 'all', label: 'All' },
              ...ROLE_FILTER_ORDER.filter((item) => USER_ROLES.includes(item)).map((item) => ({ value: item, label: ROLE_LABELS[item] })),
            ]}
          />
          <FilterSelect
            label="Estate" disabled={!!live && !scopeAccess}
            value={estate}
            onChange={withReset(setEstate)}
            options={[{ value: 'all', label: 'All' }, ...(estates.data ?? []).filter(item=>!live||!!item.recordId).map((item) => ({ value: live?item.recordId!:item.id, label: shortEstateName(item.name) }))]}
          />
          <FilterSelect<StatusFilter>
            label="Status"
            value={status}
            onChange={withReset(setStatus)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              ...(live ? [{value:'pending',label:'Pending activation'},{value:'suspended',label:'Suspended'},{value:'deactivated',label:'Deactivated'}] as const : []),
            ]}
          />
          <Button variant="ghost" onClick={resetFilters} disabled={!filtersActive}>
            Reset filters
          </Button>
        </div>

        {users.isError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : (
          <>
            <DataTable<IdentityUser | DirectoryEntry>
              caption="Users"
              sort={table.sort}
              onSort={(id) => { table.onSort(id); setPage(1) }}
              loading={users.isPending}
              rows={pageRows}
              rowKey={(user) => user.id}
              onRowActivate={(user) => navigate(userPath(user.id))}
              empty={
                <EmptyState
                  title="No users match these filters"
                  message="Change the search or filters to see more users."
                  action={
                    filtersActive ? (
                      <Button variant="secondary" onClick={resetFilters}>
                        Reset filters
                      </Button>
                    ) : undefined
                  }
                />
              }
              columns={[
                // Email is not listed; it is searchable here and shown on the user's details page.
                { id: 'user', header: 'User', sortable: true, cell: (user) => <PersonCell name={user.fullName} to={userPath(user.id)} /> },
                { id: 'id', header: 'User ID', sortable: true, width: '13%', cell: (user) => <span className={cx(styles.muted, styles.nowrap)}>{'companyUserId' in user ? user.companyUserId : user.id}</span> },
                { id: 'role', header: 'Role', sortable: true, width: '17%', cell: (user) => <RoleBadge role={user.role} /> },
                { id: 'scope', header: 'Assigned Scope', width: '24%', cell: (user) => <span className={styles.muted}>{'estateIds' in user ? scopeLabel(user) : live && user.role!=='ADMINISTRATOR'?<AssignedScope live={live} id={user.id}/>: 'Not applicable'}</span> },
                { id: 'status', header: 'Status', sortable: true, width: '12%', cell: (user) => user.status === 'active' || user.status === 'inactive' ? <StatusBadge status={user.status} /> : <Badge tone={user.status === 'pending' ? 'info' : 'neutral'}>{user.status === 'pending' ? 'Pending activation' : user.status === 'suspended' ? 'Suspended' : 'Deactivated'}</Badge> },
                {
                  id: 'actions',
                  header: 'Actions',
                  align: 'end',
                  width: live ? '164px' : '80px',
                  cell: (user) => {
                    const reason = live && editRestriction(user)
                    const path = userPath(user.id)
                    const label = 'Edit user: ' + user.fullName
                    return (
                      <div className={styles.directoryActions}>
                        {live && (reason ? (
                          <Button icon="edit" variant="secondary" disabled title={reason} aria-label={label + '. ' + reason}>Edit user</Button>
                        ) : (
                          <ButtonLink icon="edit" variant="secondary" to={path + '/edit'} title={label}
                            aria-label={label} onClick={event => event.stopPropagation()}>Edit user</ButtonLink>
                        ))}
                        <ActionMenu
                          label={`Actions for ${user.fullName}`}
                          items={[
                            { id: 'view', label: 'View details', icon: 'user', to: path },
                            ...(!live ? [{ id: 'edit', label: 'Edit user', icon: 'edit' as const, to: path + '/edit' }] : []),
                            { id: 'scope', label: 'Manage scope', icon: 'layers', to: path + '/scope', disabled: user.role === 'ADMINISTRATOR' || (!!live && !scopeAccess && user.role !== 'SUPERVISOR') },
                          ]}
                        />
                      </div>
                    )
                  },
                },
              ]}
            />
            {!users.isPending && total > 0 && (
              <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} itemLabel={`${demoWord}users`} />
            )}
          </>
        )}
      </Card>

    </div>
  )
}
