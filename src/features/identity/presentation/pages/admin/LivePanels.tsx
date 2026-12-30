import { useState } from 'react'
import panel from './dashboard/AdminDashboard.module.css'
import { localDateTime as formatDateTime, localTime, auditLabel } from '../../components/helpers'
import { formatDate } from '@/shared/utilities/format'
import { Badge, Button, DataTable, KpiCard } from '@/shared/components'
import { usePersonalAlerts, useViewer } from '../../services/queries'
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Card } from '@/shared/components'
import type { LiveManagement } from '../../../infrastructure/liveManagement'
import styles from '../../components/identity.module.css'

type Props = { live: LiveManagement }
export function Events({ live }: Props) {
  const { key, profile, can } = useViewer()
  const enabled = can('identity.audit.read')
  const q = useQuery({ queryKey: [...key, 'recent-audit'], queryFn: () => live.audit(1, ''), enabled, retry: false })
  return (
    <Card title="Administrative activity">
      {!enabled ? (
        <p>{profile.isPending ? 'Checking access...' : 'Administrative activity unavailable for this account.'}</p>
      ) : q.isError ? (
        <p role="alert">Events unavailable.</p>
      ) : q.isPending ? (
        <p role="status">Loading events...</p>
      ) : !q.data.items.length ? (
        <p>No events recorded.</p>
      ) : (
        <>
          <p className={styles.caption}>Sri Lanka time (UTC+05:30)</p>
          <DataTable caption="Recent administrative activity" rows={q.data.items.slice(0, 5).map((item,index)=>({...item,index}))}
            rowKey={r=>String(r.index)} columns={[
              {id:'date',header:'Date',cell:r=>formatDate(r.occurredAt)},
              {id:'time',header:'Time',cell:r=>localTime(r.occurredAt)},
              {id:'action',header:'Action',cell:r=>auditLabel(r.event)},
              {id:'actor',header:'Actor',cell:r=>r.actor ?? '\u2014'},
              {id:'target',header:'Target',cell:r=>r.target ?? '\u2014'},
            ]} />
        </>
      )}
      {enabled && (
        <Link className={styles.link} to="/admin/audit-logs">
          View Audit Logs
        </Link>
      )}
    </Card>
  )
}
export function SettingsSummary({ live }: Props) {
  const { key, profile, can } = useViewer()
  const enabled = can('identity.settings.manage')
  const q = useQuery({ queryKey: [...key, 'settings-summary'], queryFn: live.settings, enabled, retry: false })
  return (
    <Card title="System settings">
      <p>
        {profile.isPending
          ? 'Checking access...'
          : !enabled || q.isError
            ? 'Settings unavailable.'
            : q.isPending
              ? 'Loading settings...'
              : 'Version ' + q.data.version + (q.data.draft ? ' · Draft available' : ' · No draft')}
      </p>
    </Card>
  )
}
export function Assigned({ live, id }: Props & { id: string }) {
  const { key, can } = useViewer()
  const enabled = can('identity.roles.manage') && can('identity.users.manage')
  const q = useQuery({ queryKey: [...key, 'assigned', id], queryFn: () => live.assigned(id), enabled, retry: false })
  if (!enabled) return null
  return (
    <Card title="Assigned permissions">
      {q.isError ? (
        <p role="alert">Permissions unavailable.</p>
      ) : q.isPending ? (
        <p>Loading...</p>
      ) : !q.data.length ? (
        <p>No assigned permissions.</p>
      ) : (
        <ul>
          {q.data.map((g, i) => (
            <li key={i}>
              {g.permission.replace(/[._]/g, ' ')} {g.estateCode && g.estateCode + ' / ' + g.divisionCode} (
              {g.effective ? 'Effective' : 'Inactive'})
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
const alertText = new Map([
  ['password_verified', ['Password verified', 'Your password was accepted during authentication.']],
  ['password_rejected', ['Password rejected', 'A password submitted for your account was rejected.']],
  ['login_limited', ['Sign-in limited', 'The service limited a sign-in attempt.']],
  ['session_created', ['Session started', 'A new authenticated session started.']],
  ['session_revoked', ['Session revoked', 'Access through a session was revoked.']],
  ['password_changed', ['Password changed', 'Your account password was updated.']],
])

export function AlertCount({ live }: Props) {
  const { query: q } = usePersonalAlerts(live)
  return (
    <KpiCard
      label="Unread alerts"
      value={q.isSuccess ? q.data.unreadCount : '-'}
      caption={q.isPending ? 'Loading...' : q.isError ? 'Unavailable' : 'My Security Center'}
      icon="shield"
      tone="purple"
    />
  )
}
export function AlertFeed({ live, compact = false }: Props & { compact?: boolean }) {
  const [page, setPage] = useState(1)
  const [unread, setUnread] = useState(false)
  const client = useQueryClient()
  const { key, query: q } = usePersonalAlerts(live, page, unread)
  const mark = useMutation({
    mutationFn: live.markRead,
    onSuccess: async () => {
      if (unread && page > 1 && q.data?.items.length === 1) setPage(page - 1)
      await client.invalidateQueries({ queryKey: key })
    },
  })
  return (
    <Card
      title="Security & access alerts"
      aria-label="Security & access alerts"
      className={panel.section}
      action={
        compact ? (
          <Link className={panel.itemAction} to="/admin/security">
            Security Center
          </Link>
        ) : undefined
      }
    >
      {!compact && (
        <label>
          <input
            type="checkbox"
            checked={unread}
            disabled={mark.isPending}
            onChange={(e) => {
              setUnread(e.target.checked)
              setPage(1)
            }}
          />{' '}
          Unread only
        </label>
      )}
      {q.isError ? (
        <p role="alert">Security alerts unavailable. <Button onClick={() => void q.refetch()}>Retry alerts</Button></p>
      ) : q.isPending ? (
        <p role="status">Loading alerts...</p>
      ) : (
        <>
          <p className={panel.note}>{q.data.unreadCount} unread</p>
          {!q.data.items.length ? (
            <p role="status">{unread ? 'No unread security alerts' : 'No security alerts'}</p>
          ) : (
            <ul className={panel.items} aria-label="Security alerts">
              {q.data.items.slice(0, compact ? 3 : 10).map((item) => (
                <li key={item.id} className={panel.item}>
                  <div className={panel.itemMain + " " + styles.eventBody}>
                    <p className={panel.itemTitle}>{alertText.get(item.event)?.[0] ?? 'Account security event'}</p>
                    {!compact && <p className={panel.itemText}>{alertText.get(item.event)?.[1] ?? 'Security activity was recorded for your account.'}</p>}
                    <Badge tone={item.read ? 'neutral' : 'info'}>{item.read ? 'Read' : 'Unread'}</Badge>{' '}
                    <time className={panel.itemText} dateTime={item.occurredAt}>
                      {formatDateTime(item.occurredAt)}
                    </time>
                  </div>
                  {!item.read && (
                    <Button variant="secondary" disabled={mark.isPending} onClick={() => mark.mutate(item.id)}>
                      Mark as read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!compact && (
            <>
              <Button disabled={page === 1 || mark.isPending} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button disabled={page * 10 >= q.data.total || mark.isPending} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </>
          )}
        </>
      )}
      {mark.isError && <p role="alert">Could not mark this alert as read.</p>}
    </Card>
  )
}

export function AssignedScope({live,id}:Props & {id:string}){
const {key,can}=useViewer()
const enabled=can('identity.organization.manage')&&can('identity.users.manage')
const q=useQuery({queryKey:[...key,'pairs',id],queryFn:()=>live.assignments(id),enabled,retry:false})
if(!enabled||q.isError)return <>Unavailable</>
if(q.isPending)return <>Loading...</>
return <>{q.data.pairs.map(p=>p.estateCode+' / '+p.divisionCode).join(', ')||'No assignments'}</>
}
