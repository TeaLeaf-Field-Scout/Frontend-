import { SyntheticInsights } from './SyntheticInsights'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Banner, BarList, Button, Card, DataTable, Modal, type DataTableColumn } from '@/shared/components'
import type { LoadedReport } from '../../application/reportContracts'
import { Chart, NavigableCard } from '../components/Charts'
import { diseaseColors } from '../components/chartTheme'
import { formatDate, formatTime } from '../components/format'
import { Metrics, type Metric } from '../components/Metrics'
import styles from '../components/analytics.module.css'

const syntheticInsights = import.meta.env.DEV && import.meta.env.VITE_ANALYTICS_SYNTHETIC_INSIGHTS === 'true'

const colors = [...diseaseColors, '#a24739', '#23827a']
const display = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' ')
const dateTime = (instant: string | null) => instant ? formatDate(instant) + ' · ' + formatTime(instant) : 'Unknown'
const pct = (value: number) => Math.round(value) + '%'
const withQuery = (path: string, query: URLSearchParams, changes: Record<string, string> = {}) => {
  const params = new URLSearchParams(query)
  Object.entries(changes).forEach(([key, value]) => { if (value) params.set(key, value); else params.delete(key) })
  return { pathname: path, search: params.toString() }
}
const metric = (label: string, value: string | number, detail: string, icon: Metric['icon'] = 'chart', to?: Metric['to']): Metric =>
  ({ label, value, detail, icon, tone: 'info', to })
const column = <T,>(header: string, cell: (row: T) => ReactNode, id = header): DataTableColumn<T> => ({ id, header, cell })
function Table<T extends { id: string }>({ title, rows, columns }: { title: string; rows: T[]; columns: DataTableColumn<T>[] }) {
  return <Card><DataTable caption={title} rows={rows} columns={columns} rowKey={(row) => row.id} empty="No records match these filters." /></Card>
}

function Donut({ data }: { data: { id: string; name: string; count: number }[] }) {
  const total = data.reduce((sum, row) => sum + row.count, 0)
  let from = 0
  const slices = data.map(({ count }, index) => {
    const end = from + (total ? count * 100 / total : 0)
    const slice = colors[index % colors.length] + ' ' + from + '% ' + end + '%'
    from = end
    return slice
  })
  return <Card title="Suspected disease distribution">
    <div className={styles.donut} role="img" aria-label={total + ' suspected observations'}>
      <div className={styles.donutRing} style={{ background: total ? 'conic-gradient(' + slices.join(', ') + ')' : 'var(--tl-bg-neutral-soft)' }} />
      <div className={styles.donutLabel}><strong>{total}</strong><span>observations</span></div>
    </div>
    <ul className={styles.diseaseLegend}>{data.map((item, index) =>
      <li key={item.id}><i className={styles.swatch} style={{ background: colors[index % colors.length] }} /><span>{item.name}</span><strong>{item.count}</strong></li>)}</ul>
  </Card>
}

function Trend({ buckets, plan, series, line = false }: {
  buckets: { label: string; start: string; end: string }[]
  plan: { chartable: boolean; granularity: string; reason: string }
  series: { name: string; color: string; values: number[] }[]
  line?: boolean
}) {
  return <Card title={'Trends by ' + plan.granularity}>
    {plan.reason !== 'none' && <p className={styles.caption}>Grouping adjusted for this date range.</p>}
    {plan.chartable ? <Chart title="Reporting trends" labels={buckets.map(({ label }) => label)}
      dataLabels={buckets.map(({ start, end }) => start + ' – ' + end)} series={series} thinLabels line={line} area={line} />
      : <Banner tone="info">Choose a shorter period to display this chart.</Banner>}
    {plan.granularity === 'month' && <DataTable caption="Monthly trend values" rows={buckets.map((bucket, index) => ({ ...bucket, index }))}
      rowKey={row => row.start} empty="No monthly periods are available."
      columns={[
        { id: 'period', header: 'Period', cell: row => row.start + ' to ' + row.end },
        ...series.map(item => ({ id: item.name, header: item.name, cell: (row: { index: number }) => item.values[row.index] })),
      ]} />}
  </Card>
}

type Counts = { totalObservations: number; verified: number; awaitingReview: number; flagged: number }
function SummaryTable<T extends Counts & { id: string; name: string }>({ title, rows, link, extra }: {
  title: string; rows: T[]; link?: (row: T) => ReactNode; extra?: DataTableColumn<T>[]
}) {
  return <Table title={title} rows={rows} columns={[
    column<T>('Name', (row) => link ? link(row) : row.name),
    column<T>('Observations', (row) => row.totalObservations),
    column<T>('Verified', (row) => row.verified),
    column<T>('Awaiting review', (row) => row.awaitingReview),
    column<T>('Flagged', (row) => row.flagged), ...extra ?? [],
  ]} />
}

export function HttpReportView({ report, query, filterReset }: { report: LoadedReport; query: URLSearchParams; filterReset?: number }) {
  const { name, data } = report
  const periodLink = (path: string) => withQuery(path, query)
  switch (name) {
    case 'dashboard':
      return <>
        <Metrics items={[
          metric('Total observations', data.totalObservations, data.estatesWithObservations + ' estates', 'leaf', periodLink('/analytics/observations')),
          metric('Verified', data.verified, pct(data.verificationRatePercent) + ' of observations', 'check', periodLink('/analytics/observations')),
          metric('Awaiting review', data.awaitingReview, 'Submitted, resubmitted, or in review', 'clock', periodLink('/analytics/bottlenecks')),
          metric('Confirmed diagnoses', data.confirmedDiagnoses, 'Expert confirmations in this period', 'leaf', periodLink('/analytics/suspected-vs-confirmed')),
        ]} />
        <div className={styles.grid + ' ' + styles.dashboardGrid}>
          <Trend {...data.trend} series={[{ name: 'Observations', color: colors[0], values: data.trend.buckets.map(({ count }) => count) }]} line />
          <Donut data={data.suspectedByDisease} />
        </div>
      </>
    case 'estates': {
      const estates = data.rows
      return <>
        <SummaryTable title="Estate overview" rows={[...estates, { ...data.totals, id: 'total', name: 'Total', suspectedByDisease: [] }]}
          link={(row) => row.id === 'total' ? row.name : <Link className={styles.tableLink} to={withQuery('/analytics/divisions', query, { estateId: row.id, divisionId: '' })}>{row.name}</Link>}
          extra={[column<(typeof estates)[number]>('Resubmitted', r => r.countsByStatus.resubmitted), column<(typeof estates)[number]>('Correction req.', r => r.countsByStatus.correction_requested),
            column<(typeof estates)[number]>('Referred', r => r.countsByStatus.referred), column<(typeof estates)[number]>('Confirmed', r => r.confirmedDiagnoses), column<(typeof estates)[number]>('Verified %', r => pct(r.verificationRatePercent))]} />
        <div className={styles.grid + ' ' + styles.equalGrid}>
          <Card title="Review outcomes by estate"><Chart title="Review outcomes by estate" labels={estates.map(({name}) => name)} series={[
            { name: 'Verified', color: colors[0], values: estates.map(({verified}) => verified) },
            { name: 'Open', color: colors[1], values: estates.map(({awaitingReview}) => awaitingReview) },
            { name: 'Flagged', color: colors[4], values: estates.map(({flagged}) => flagged) },
          ]} /></Card>
          <Card title="Verification rate"><BarList label="Verification rate by estate" max={100} items={estates.map(row =>
            ({ id: row.id, label: row.name, value: Math.round(row.verificationRatePercent), color: colors[0] }))} /></Card>
        </div>
      </>
    }
    case 'divisions':
      return <>
        <NavigableCard title="Observations by division" label="View Observation Statistics" to={periodLink('/analytics/observations')}><Chart
          title="Observations by division" labels={data.rows.map(({name}) => name)}
          series={[{ name: 'Observations', color: colors[0], values: data.rows.map(({totalObservations}) => totalObservations) }]} /></NavigableCard>
        <SummaryTable title="Division observation summaries" rows={data.rows}
          link={(row) => <Link className={styles.tableLink} to={withQuery('/analytics/filters', query, { estateId: row.estateId, divisionId: row.id })}>{row.name}</Link>}
          extra={[column<(typeof data.rows)[number]>('Estate', row => row.estateName), column<(typeof data.rows)[number]>('Top suspected disease', row => row.topSuspectedDisease?.name ?? '—')]} />
        {syntheticInsights && <SyntheticInsights key={filterReset} query={query} snapshotVersion={data.meta.snapshotId} view="blocks" />}
      </>
    case 'observations':
      return <>
        <Metrics items={[
          metric('Total observations', data.totalObservations, 'Captured in this period', 'leaf'),
          metric('Reviewed', data.reviewed, pct(data.reviewRatePercent), 'check'),
          metric('Open items', data.awaitingReview, pct(data.awaitingReviewRatePercent), 'clock'),
          metric('Flag rate', pct(data.flagRatePercent), data.flagged + ' flagged', 'flag'),
        ]} />
        <div className={styles.grid + ' ' + styles.equalGrid}>
          <Trend {...data.trend} series={[{ name: 'Observations', color: colors[0], values: data.trend.buckets.map(({count}) => count) }]} />
          <NavigableCard title="Observations by review status" label="View Review Bottlenecks" to={periodLink('/analytics/bottlenecks')}>
            <BarList label="Observation review statuses" items={Object.entries(data.countsByStatus).map(([id, value], index) =>
              ({ id, label: display(id), value, color: colors[index % colors.length] }))} />
          </NavigableCard>
        </div>
      </>
    case 'diseases':
      return <div className={styles.grid + ' ' + styles.diseaseGrid}>
        <Donut data={data.rows.map(row => ({ ...row, count: row.suspected }))} />
        <div className={styles.stack}>
          <Table title="Suspected and confirmed disease distribution" rows={data.rows} columns={[
            column<(typeof data.rows)[number]>('Disease', row => <Link className={styles.tableLink} to={withQuery('/analytics/diseases', query, { diseaseId: row.id })}>{row.name}</Link>),
            column<(typeof data.rows)[number]>('Suspected', row => row.suspected),
            ...data.estates.map(estate => column<(typeof data.rows)[number]>(estate.name, row => row.suspectedByEstate.find(item => item.estateId === estate.id)?.count ?? 0, estate.id)),
            column<(typeof data.rows)[number]>('Confirmed', row => row.confirmed), column<(typeof data.rows)[number]>('Share', row => pct(row.percentage)),
          ]} />
          <Banner tone="info">Suspected counts use capture dates. Expert confirmations use diagnosis dates.</Banner>
          <Card title="Suspected disease by estate"><Chart title="Suspected disease by estate"
            labels={data.estates.map(({name}) => name)} series={data.rows.map((row, index) => ({
              name: row.name, color: colors[index % colors.length],
              values: data.estates.map(({id}) => row.suspectedByEstate.find(item => item.estateId === id)?.count ?? 0),
            }))} /></Card>
        </div>
      </div>
    case 'suspected-vs-confirmed':
      return <>
        <Banner tone="info">Field suspicions and expert confirmations use different event dates and populations.</Banner>
        <div className={styles.grid + ' ' + styles.trendsGrid}>
          <Trend {...data.trend} series={[
            { name: 'Suspected (field)', color: colors[0], values: data.trend.buckets.map(row => row.suspected) },
            { name: 'Confirmed (expert)', color: colors[1], values: data.trend.buckets.map(row => row.confirmed) },
          ]} />
          <div className={styles.stack}>
            <Table title="Confirmed expert diagnoses" rows={data.diagnoses.rows} columns={[
              column<(typeof data.diagnoses.rows)[number]>('Diagnosis', row => row.id), column<(typeof data.diagnoses.rows)[number]>('Case', row => row.caseId),
              column<(typeof data.diagnoses.rows)[number]>('Disease', row => row.disease.name), column<(typeof data.diagnoses.rows)[number]>('Confirmed', row => dateTime(row.confirmedAt)),
            ]} />
            <Card title="Referral follow-up">
              <p>Awaiting diagnosis: {data.awaitingDiagnosis.total} {data.awaitingDiagnosis.caseIds.join(', ')}</p>
              <p>Unlinked referrals: {data.unlinkedReferrals.total} {data.unlinkedReferrals.referralIds.join(', ')}</p>
            </Card>
          </div>
        </div>
        {syntheticInsights && <SyntheticInsights query={query} view="geographic" />}
      </>
    case 'bottlenecks':
      return <Bottlenecks data={data} />
    case 'filters': {
      const { measure, statuses } = data.applied
      return <>
        <Card title="Report preview by division"><Chart title="Report preview by division" labels={data.rows.map(({name}) => name)} series={[
          ...measure !== 'confirmed' ? [{ name: 'Observations', color: colors[0], values: data.rows.map(row => row.totalObservations) }] : [],
          ...measure !== 'suspected' ? [{ name: 'Expert-confirmed', color: colors[1], values: data.rows.map(row => row.confirmedDiagnoses) }] : [],
        ]} /></Card>
        <Table title="Reporting filter results" rows={data.rows} columns={[
          column<(typeof data.rows)[number]>('Division', row => row.name), column<(typeof data.rows)[number]>('Estate', row => row.estateName), column<(typeof data.rows)[number]>('Total', row => row.totalObservations),
          ...statuses.map((status) => column<(typeof data.rows)[number]>(display(status), row => row.countsByStatus[status])),
          ...measure !== 'confirmed' ? [column<(typeof data.rows)[number]>('Suspected disease', row => row.topSuspectedDisease?.name ?? '—')] : [],
          ...measure !== 'suspected' ? [column<(typeof data.rows)[number]>('Expert-confirmed', row => row.confirmedDiagnoses)] : [],
        ]} />
      </>
    }
    case 'freshness':
      return <>
        <Metrics items={[
          metric('Last full refresh', dateTime(data.lastFullRefreshAt), 'Publication time', 'refresh'),
          metric('Refresh schedule', data.refreshSchedule?.frequency ?? 'Unknown', data.refreshSchedule?.localTime ?? 'Unavailable', 'clock'),
          metric('Fresh datasets', data.summary.fresh + ' of ' + data.summary.total, data.summary.delayed + ' delayed · ' + data.summary.unknown + ' unknown'),
        ]} />
        <Table title="Dataset freshness information" rows={data.datasets} columns={[
          column<(typeof data.datasets)[number]>('Dataset', row => row.name), column<(typeof data.datasets)[number]>('Last refreshed', row => dateTime(row.updatedAt)),
          column<(typeof data.datasets)[number]>('Expected', row => row.frequency ?? 'Unknown'), column<(typeof data.datasets)[number]>('Status', row => display(row.status)),
          column<(typeof data.datasets)[number]>('Age', row => row.ageHours === null ? 'Unknown' : row.ageHours + ' hours'),
        ]} />
        <p className={styles.caption}>Metadata checked {dateTime(data.checkedAt)}. Checking again does not update source data.</p>
      </>
  }
}

function Bottlenecks({ data }: { data: Extract<LoadedReport, { name: 'bottlenecks' }>['data'] }) {
  const [detail, setDetail] = useState<(typeof data.queue.rows)[number] | null>(null)
  return <>
    <Metrics items={[
      metric('Open items', data.open, 'Awaiting a decision', 'inbox'),
      metric('Waiting over 7 days', data.waitingOverSevenDays, 'Local demo threshold', 'clock'),
      metric('Average age of open items', data.averageOpenAgeDays.toFixed(1), 'Days since capture'),
      metric('Pending correction approvals', data.pendingCorrectionApprovals, 'Awaiting a decision', 'flag'),
    ]} />
    <div className={styles.grid + ' ' + styles.bottleneckGrid}>
      <Card title="Average age by current status"><BarList label="Average age in days by current status" items={
        Object.entries(data.averageAgeByStatus).map(([id, value], index) =>
          ({ id, value, label: display(id), color: colors[index % colors.length] }))
      } /></Card>
      <Table title="Longest-waiting observations" rows={data.queue.rows} columns={[
        column<(typeof data.queue.rows)[number]>('Observation', row => <button type="button" className={styles.tableLink} onClick={() => setDetail(row)}>{row.id}</button>),
        column<(typeof data.queue.rows)[number]>('Division', row => row.divisionName), column<(typeof data.queue.rows)[number]>('Stage', row => display(row.status)),
        column<(typeof data.queue.rows)[number]>('Captured', row => formatDate(row.capturedAt)), column<(typeof data.queue.rows)[number]>('Waiting', row => row.ageDays + ' d'),
      ]} />
    </div>
    {detail && <Modal open title={detail.id} onClose={() => setDetail(null)} footer={<Button onClick={() => setDetail(null)}>Close</Button>}>
      <p>Division: {detail.divisionName}</p><p>Captured: {dateTime(detail.capturedAt)}</p>
      <p>Current review status: {display(detail.status)}</p><p>Suspected disease: {detail.suspectedDisease?.name ?? 'Unknown'}</p>
      <p>Expert diagnosis: {detail.diagnosis?.disease.name ?? 'Unavailable'}</p>
    </Modal>}
  </>
}
