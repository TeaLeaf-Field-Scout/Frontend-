import { useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import type { SyntheticPoint } from '../../application/syntheticInsights'
import { useAnalyticsServices } from '../services/analyticsServices'
import { Banner, Card, DataTable, SelectField } from '@/shared/components'
import { Chart } from '../components/Charts'
import { BushMeasurementReport } from './BushMeasurementReport'
import styles from './SyntheticInsights.module.css'

type Marker = SyntheticPoint & { kind: 'Suspected' | 'Confirmed' }

export function SyntheticInsights({ query, view, snapshotVersion }: { query: URLSearchParams; view: 'geographic' | 'blocks'; snapshotVersion?: string }) {
  const params = new URLSearchParams()
  for (const key of ['estateId', 'divisionId', 'period', 'from', 'to', 'diseaseId', 'version']) {
    const value = query.get(key)
    if (value) params.set(key, value)
  }
  if (view === 'blocks') {
    const search = query.get('query')
    if (search) params.set('query', search)
    if (snapshotVersion) params.set('version', snapshotVersion)
  }
  const scope = params.toString()
  return <SyntheticPanel key={scope} scope={scope} view={view} />
}

function SyntheticPanel({ scope, view }: { scope: string; view: 'geographic' | 'blocks' }) {
  const { readSyntheticInsights } = useAnalyticsServices()
  const [blockId, setBlock] = useState('')
  const [period, setPeriod] = useState('')
  const [comparison, setComparison] = useState('')
  const params = new URLSearchParams(scope)
  if (blockId) params.set('blockId', blockId)
  const filter = params.toString()
  const request = useQuery({
    queryKey: ['synthetic-development-insights', filter],
    retry: false,
    placeholderData: view === 'blocks' ? keepPreviousData : undefined,
    queryFn: ({ signal }) => {
      if (!readSyntheticInsights) throw new Error('Synthetic insights unavailable')
      return readSyntheticInsights(filter, signal)
    },
    enabled: Boolean(readSyntheticInsights),
  })
  const data = request.isPlaceholderData ? undefined : request.data
  const blocks = request.data?.blocks
  const points: Marker[] = data ? [
    ...data.captures.map(row => ({ ...row, kind: 'Suspected' as const })),
    ...data.confirmations.map(row => ({ ...row, kind: 'Confirmed' as const })),
  ] : []
  const bounds = points.reduce((area, row) => ({
    west: Math.min(area.west, row.longitude), east: Math.max(area.east, row.longitude),
    south: Math.min(area.south, row.latitude), north: Math.max(area.north, row.latitude),
  }), { west: 180, east: -180, south: 90, north: -90 })
  const months = [...new Set(points.map(row => row.date.slice(0, 7)))].sort()
  const options = [{ value: '', label: 'All months in selection' }, ...months.map(month => ({ value: month, label: month }))]
  return <Card title={view === 'geographic' ? 'Recorded observation distribution over time' : 'Synthetic block comparison'}>
    <Banner tone="info">Synthetic development data only. Locations and block names are fictional and excluded from existing exports.</Banner>
    {blocks && <SelectField label="Synthetic block" value={blockId} onChange={event => {
      setBlock(event.target.value); setPeriod(''); setComparison('')
    }} options={[{ value: '', label: 'All authorized blocks' }, ...blocks.map(row => ({ value: row.id, label: row.name }))]} />}
    {(request.isPending || request.isPlaceholderData) && <p role="status">Loading synthetic insights...</p>}
    {request.isError && <p role="alert">Synthetic insights are unavailable for this selection.</p>}
    {data && view === 'geographic' && <>
      <p>Schematic coordinate plot. Circles show suspected events by capture date. Squares show confirmations by diagnosis date. Locations without a matching fixture are omitted.</p>
      <div className={styles.windows}>
        <div><SelectField label="Primary month" value={period} options={options} onChange={event => setPeriod(event.target.value)} />
          <Schematic bounds={bounds} points={points.filter(row => !period || row.date.startsWith(period))} /></div>
        <div><SelectField label="Comparison month" value={comparison} options={options} onChange={event => setComparison(event.target.value)} />
          <Schematic bounds={bounds} points={points.filter(row => !comparison || row.date.startsWith(comparison))} /></div>
      </div>
    </>}
    {data && view === 'blocks' && <>
      <p>Capture counts use the capture date and recorded block membership. Confirmed diagnoses use the confirmation date.</p>
      {data.comparison.length > 0 && <Chart title="Synthetic block observations" labels={data.comparison.map(row => row.name)}
        series={[
          { name: 'Observations', color: '#287257', values: data.comparison.map(row => row.observations) },
          { name: 'Verified', color: '#46618c', values: data.comparison.map(row => row.verified) },
        ]} />}
      <DataTable caption="Synthetic block comparison" rows={data.comparison} rowKey={row => row.id} empty="No authorized synthetic blocks match these filters."
        columns={[
          { id: 'block', header: 'Block', cell: row => row.name },
          { id: 'all', header: 'Observations', cell: row => row.observations },
          { id: 'verified', header: 'Verified', cell: row => row.verified },
          { id: 'suspected', header: 'Captures with suspected disease', cell: row => row.suspectedTagged },
          { id: 'confirmed', header: 'Confirmed diagnoses', cell: row => row.confirmed },
          { id: 'awaiting', header: 'Awaiting review', cell: row => row.awaitingReview },
          { id: 'flagged', header: 'Flagged', cell: row => row.flagged },
        ]} />
      <BushMeasurementReport report={data.measurementReport} snapshotAsOf={data.snapshotAsOf} />
      <DataTable caption="Synthetic bush measurements" rows={data.measurements}
        rowKey={row => row.bushId + ':' + row.measuredOn} empty="No synthetic measurements match these filters."
        columns={[
          { id: 'bush', header: 'Bush', cell: row => row.bushId },
          { id: 'block', header: 'Block', cell: row => data.blocks.find(block => block.id === row.blockId)?.name ?? row.blockId },
          { id: 'date', header: 'Measured on', cell: row => row.measuredOn },
          { id: 'leaves', header: 'Leaves counted', cell: row => row.leafCount },
        ]} />
    </>}
  </Card>
}

function Schematic({ points, bounds }: {
  points: Marker[]
  bounds: { west: number; east: number; south: number; north: number }
}) {
  const x = (longitude: number) => bounds.east === bounds.west ? 50 : 8 + 84 * (longitude - bounds.west) / (bounds.east - bounds.west)
  const y = (latitude: number) => bounds.north === bounds.south ? 50 : 8 + 84 * (bounds.north - latitude) / (bounds.north - bounds.south)
  if (!points.length) return <p>No mapped synthetic events in this period.</p>
  return <>
    <div className={styles.plot} aria-hidden="true">
      {points.map(row => <span key={row.kind + row.id} title={row.kind + ': ' + (row.disease ?? 'Unknown disease')}
        className={row.kind === 'Confirmed' ? styles.confirmed : styles.suspected}
        style={{ left: x(row.longitude) + '%', top: y(row.latitude) + '%' }} />)}
    </div>
    <ul>{points.map(row => <li key={row.kind + row.id}>{row.date} {row.kind}: {row.disease ?? 'Unknown disease'}</li>)}</ul>
  </>
}
