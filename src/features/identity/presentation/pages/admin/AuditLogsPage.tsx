import { formatDate } from '@/shared/utilities/format'
import { auditLabel, localTime } from '../../components/helpers'
import { useViewer } from '../../services/queries'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { DataTable, SearchInput, Pagination, Card } from '@/shared/components'
import { useIdentityServices } from '../../services/identityServices'
import type { LiveManagement } from '../../../infrastructure/liveManagement'
import { Link } from 'react-router'
import { PageHeader, usePageBreadcrumbs } from '@/shared/components'
import { useDemoWording } from '../../components/helpers'
import styles from '../../components/identity.module.css'
import { AuditLogTable } from './audit/AuditLogTable'

/**
 * ID-18 Audit Logs: the centralized, read-only administrative audit trail. Records come from
 * the shared audit source that every administrative action writes to; nothing here creates,
 * edits or deletes a record.
 */
export function AuditLogsPage() {
  usePageBreadcrumbs([{ label: 'Administration', to: '/admin' }, { label: 'Audit Logs' }])
  const { live } = useIdentityServices()
  const { demo } = useDemoWording()
  return (
    <div className={styles.workspace}>
      <PageHeader
        title="Audit Logs"
        subtitle={`Every recorded administrative action: users, access, estates, divisions, device sessions and configuration.${demo ? ' Demonstration data: records made in this tab are kept in memory only.' : ''}`}
      />
      {live ? (
        <AuditRecords live={live} />
      ) : (
        <AuditLogTable
          title="Administrative audit log"
          emptyMessage="No administrative actions have been recorded yet."
          note={
            <>
              Audit records cannot be edited or deleted. Sign-in attempts, MFA administration and password recovery are not
              recorded by this source yet. Security-related records are also shown in{' '}
              <Link to="/admin/security?tab=events" className={styles.link}>
                Security Center › Security Events
              </Link>
              .
            </>
          }
        />
      )}
    </div>
  )
}

function AuditRecords({ live }: { live: LiveManagement }) {
  const [page, setPage] = useState(1)
  const [term, setTerm] = useState('')
  const { key, can, profile } = useViewer()
  const allowed = can('identity.users.manage') && can('identity.audit.read')
  const entries = useQuery({
    enabled: allowed,
    queryKey: [...key, 'audit', page, term],
    queryFn: () => live.audit(page, term),
    retry: false,
  })
  if (!allowed) return <p role="status">{profile.isPending ? 'Checking access...' : profile.isError ? 'Unable to verify access.' : 'Audit access is required.'}</p>
  return (
    <Card title="Administrative audit log">
      <SearchInput
        label="Search administrative audit log"
        placeholder="User ID, action, source, permission or ticket"
        value={term}
        onChange={(e) => {
          setPage(1)
          setTerm(e.target.value)
        }}
      />
      <p className={styles.caption}>Last 31 days. Sri Lanka time (UTC+05:30).</p>
      {entries.isError ? <p role="alert">Audit records unavailable. <button className={styles.textButton} onClick={() => void entries.refetch()}>Retry</button></p> : entries.data ? (
        <>
          <DataTable
            caption="Administrative audit log"
            rows={entries.data.items.map((r, index) => ({ ...r, index }))}
            rowKey={(r) => String(r.index)}
            empty={<p>No matching records.</p>}
            columns={[
              { id: 'date', header: 'Date', cell: r => formatDate(r.occurredAt) },
              { id: 'time', header: 'Time', cell: r => localTime(r.occurredAt) },
              { id: 'event', header: 'Action', cell: (r) => (
                <>
                  <span>{auditLabel(r.event)}</span>
                  {r.source && <div className={styles.caption}>Source: {r.source}</div>}
                  {r.permission && <div>{r.permission}</div>}
                  {r.ticket && <div>Ticket: {r.ticket}</div>}
                  {r.reason && <div>Reason: {r.reason}</div>}
                </>
              ) },
              { id: 'actor', header: 'Actor', cell: (r) => r.actorType === 'operator' ? 'Operator' : r.actor ?? '\u2014' },
              { id: 'target', header: 'Target', cell: (r) => r.target ?? '\u2014' },
            ]}
          />
          <Pagination page={page} pageSize={20} total={entries.data.total} onPageChange={setPage} itemLabel="records" />
        </>
      ) : (
        <p role="status">{entries.isError ? 'Audit records unavailable' : 'Loading audit records...'}</p>
      )}
    </Card>
  )
}
