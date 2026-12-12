import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { Banner, Button, Card, Modal, PageHeader } from '@/shared/components'
import { ANALYTICS_TITLES, type AnalyticsScreen } from '../../domain/models'
import type { ReportName } from '../../application/reportContracts'
import { AnalyticsHttpError, reportParameters, type ReportReader } from '../../application/reportPort'
import { HttpReportFilters } from '../components/HttpReportFilters'
import { formatDate, formatTime } from '../components/format'
import type { EstateExportSender } from '../../application/estateExport'
import { EstateExportActions, type LocalExportSession } from '../components/EstateExportActions'
import { Alert } from '../ui/alert'
import { Card as LoadingCard } from '../ui/card'
import { Skeleton } from '../ui/skeleton'
import { DataFreshnessPanel } from '../components/DataFreshnessPanel'
import { HttpReportView } from './HttpReportViews'
import styles from '../components/analytics.module.css'

type Continuation = { cursor: string }

export function HttpAnalyticsPage({ screen, read, sendExport }: { screen: AnalyticsScreen; read: ReportReader; sendExport?: EstateExportSender }) {
  const [search, setSearch] = useSearchParams()
  const name: ReportName = screen === 'trends' ? 'suspected-vs-confirmed' : screen
  const [loading, setLoading] = useState(false)
  const [exportSession, setExportSession] = useState<LocalExportSession>()
  return <>
    <div role="status" className="tl-visually-hidden">{loading ? 'Loading Analytics report' : ''}</div>
    <HttpReportPage key={name + ':' + search.toString()} screen={screen} name={name} search={search} read={read}
      setSearch={next => setSearch(next)} onLoadingChange={setLoading} session={name === 'estates' ? exportSession : undefined} setSession={setExportSession} sendExport={sendExport} />
  </>
}

function HttpReportPage({ screen, name, search, read, setSearch, onLoadingChange, session, setSession, sendExport }: {
  sendExport?: EstateExportSender; session?: LocalExportSession; setSession: (session?: LocalExportSession) => void
  screen: AnalyticsScreen; name: ReportName; search: URLSearchParams; read: ReportReader; setSearch: (next: URLSearchParams) => void; onLoadingChange: (loading: boolean) => void
}) {
  const [filterReset, setFilterReset] = useState(0)
  const [showFilters, setShowFilters] = useState(false)
  const [pages, setPages] = useState<Continuation[]>([])
  const [pinnedVersion, setPinnedVersion] = useState<string>()
  const continuation = pages.at(-1)
  const params = reportParameters(name, search)
  const paged = name === 'bottlenecks' || name === 'suspected-vs-confirmed'
  if (paged) params.set('limit', '5')
  if (pinnedVersion) params.set('version', pinnedVersion)
  if (continuation) params.set('cursor', continuation.cursor)

  const request = useQuery({
    queryKey: ['local-http-analytics', name, params.toString(), ...(session ? [session.id] : [])],
    queryFn: ({ signal }) => read(name, params, signal, session?.credential),
    ...(session ? { gcTime: 0, refetchOnWindowFocus: false } : {}),
    retry: false,
  })
  useEffect(() => { onLoadingChange(request.isPending) }, [onLoadingChange, request.isPending])
  const optionQuery = useQuery({
    queryKey: ['local-http-analytics', 'filters', ''],
    queryFn: ({ signal }) => read('filters', new URLSearchParams(), signal),
    enabled: name !== 'freshness' && (name !== 'filters' || params.size > 0),
    staleTime: 30_000,
    retry: false,
  })
  const freshness = useQuery({
    queryKey: ['local-http-analytics', 'freshness', ''],
    queryFn: ({ signal }) => read('freshness', new URLSearchParams(), signal),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const freshnessReport = freshness.data?.name === 'freshness' ? freshness.data : undefined
  const summary = freshnessReport?.data.summary
  const freshnessStatus = freshness.isError ? 'Unavailable.'
    : summary?.total ? summary.fresh + ' of ' + summary.total + ' datasets fresh; ' + summary.delayed + ' delayed; ' + summary.unknown + ' unknown.'
      : 'Unknown for the available reporting datasets.'
  function refreshReportingData() {
    void request.refetch({ cancelRefetch: false })
    void freshness.refetch({ cancelRefetch: false })
  }
  const optionReport = name === 'filters' && params.size === 0 ? request.data : optionQuery.data
  const options = optionReport?.name === 'filters' ? optionReport.data.options : null
  const report = request.data
  const next = report?.name === 'bottlenecks' ? report.data.queue.nextCursor
    : report?.name === 'suspected-vs-confirmed' ? report.data.diagnoses.nextCursor : null
  const expiry = request.error instanceof AnalyticsHttpError && request.error.status === 409
  const invalidCursor = continuation && request.error instanceof AnalyticsHttpError && request.error.status === 400
  const asOf = report?.data.meta.asOf
  const subtitle = asOf ? 'Data as of ' + formatDate(asOf) + ' · ' + formatTime(asOf) + ' (UTC+05:30)' : undefined

  function restart() {
    const fresh = new URLSearchParams(search)
    fresh.delete('version')
    setPages([])
    setPinnedVersion(undefined)
    setSearch(fresh)
  }
  function apply(filters: URLSearchParams) {
    const next = new URLSearchParams(filters)
    next.delete('version')
    setPages([])
    setPinnedVersion(undefined)
    setSearch(next)
    setShowFilters(false)
  }
  return <div className="flex min-w-0 flex-col gap-5" data-screen={screen}>
    <PageHeader title={ANALYTICS_TITLES[screen].title} subtitle={subtitle} actions={<>
      {name !== 'filters' && <Button variant="secondary" icon="filter" onClick={() => setShowFilters(true)}>Filters</Button>}
      {sendExport ? <EstateExportActions name={name} unified sendExport={sendExport} session={session} setSession={setSession}
        applied={params} report={!request.isError ? report?.data : undefined}
        loading={request.isFetching} refresh={() => { void request.refetch() }} />
        : <Button variant="secondary" icon="download" disabled title="Export is unavailable for this report.">Export</Button>}
    </>} />
    <DataFreshnessPanel status={freshnessStatus} checking={request.isFetching || freshness.isFetching}
      error={freshness.isError} onRefresh={refreshReportingData} initiallyExpanded={search.get('freshness') === 'details'}
      details={name === 'dashboard' ? <>
        {freshnessReport && !freshness.isError
          ? <HttpReportView report={freshnessReport} query={new URLSearchParams()} />
          : <p>Dataset details are {freshness.isPending ? 'loading' : 'unavailable'}.</p>}
        <p>Reporting metadata can lag behind live review and diagnosis activity. Refreshing does not update source data.</p>
        {sendExport && <EstateExportActions name="freshness" buttonLabel="Export Data Freshness report"
          unified sendExport={sendExport} applied={new URLSearchParams()} setSession={() => undefined}
          report={freshness.isError ? undefined : freshnessReport?.data} loading={freshness.isFetching}
          refresh={() => { void freshness.refetch({ cancelRefetch: false }) }} />}
      </> : undefined} />
    <Banner tone="info">Local Analytics API · synthetic data.</Banner>
    {request.isPending ? <LoadingCard className="p-4" aria-hidden="true"><Skeleton className="h-[240px]" /></LoadingCard>
      : request.isError ? <Card>
        <Alert><p>{expiry ? 'This Analytics snapshot expired.' : request.error.message}</p></Alert>
        <Button onClick={expiry || invalidCursor ? restart : () => { void request.refetch() }}>
          {expiry || invalidCursor ? 'Load latest snapshot' : 'Retry'}
        </Button>
      </Card>
      : report && <>
        {'totalObservations' in report.data && report.data.totalObservations === 0 &&
          <Banner tone="info">No observations captured in this selection.</Banner>}
        <div className={name === 'filters' ? styles.grid + ' ' + styles.filtersGrid : styles.page}>
          {name === 'filters' && <Card title="Reporting filters">{options
            ? <HttpReportFilters options={options} initial={search} name={name} apply={apply} onReset={() => setFilterReset(value => value + 1)} />
            : <Button onClick={() => { void optionQuery.refetch() }}>Retry filter options</Button>}</Card>}
          <div className={styles.stack}><HttpReportView report={report} query={search} filterReset={filterReset} /></div>
        </div>
        {paged && (pages.length > 0 || next) && <nav className={styles.buttonRow} aria-label="Report pages">
          <Button variant="secondary" disabled={!pages.length} onClick={() => setPages(previous => previous.slice(0, -1))}>Previous</Button>
          <span>Page {pages.length + 1}</span>
          <Button variant="secondary" disabled={!next} onClick={() => {
            if (next) {
              setPinnedVersion(report.data.meta.snapshotId)
              setPages(previous => [...previous, { cursor: next }])
            }
          }}>Next</Button>
        </nav>}
      </>}
    {showFilters && <Modal open title="Reporting filters" onClose={() => setShowFilters(false)}>
      {options ? <HttpReportFilters options={options} initial={search} name={name} apply={apply} onReset={() => setFilterReset(value => value + 1)} />
        : optionQuery.isError ? <div role="alert"><p>{optionQuery.error.message}</p>
          <Button onClick={() => { void optionQuery.refetch() }}>Retry filter options</Button></div>
          : <Skeleton className="h-[160px]" />}
    </Modal>}
  </div>
}
