import type { z } from 'zod'
import type { MeasurementReport, measurementSummarySchema } from '../../application/measurementReportContract'
import { Banner, Card, DataTable } from '@/shared/components'
import { Chart } from '../components/Charts'

export function BushMeasurementReport({ report, snapshotAsOf }: { report: MeasurementReport; snapshotAsOf: string }) {
  return <Card title="Synthetic bush measurement summary">
    <Banner tone="info">Fictional leaf counts only. Bush health scoring is unavailable. These measurements are excluded from exports.</Banner>
    <p>Reporting snapshot <time dateTime={snapshotAsOf}>{snapshotAsOf}</time>. This timestamp describes the reporting snapshot.</p>
    {report.diseaseFiltered
      ? <p>Measurements are unavailable with a disease filter because the fixture has no disease relationship.</p>
      : <>
        <dl>
          <dt>Samples</dt><dd>{report.samples}</dd>
          <dt>Distinct measured bushes</dt><dd>{report.bushes}</dd>
          <dt>Latest measurement in selection</dt><dd>{report.latestOn ?? 'Unavailable'}</dd>
        </dl>
        <MeasurementGroups caption="Bush measurements by estate" rows={report.byEstate} />
        <MeasurementGroups caption="Bush measurements by division" rows={report.byDivision} />
        <MeasurementGroups caption="Bush measurements by block" rows={report.byBlock} />
        {report.samples > 0 && report.history.length <= 120 && <Chart title="Monthly bush measurement samples"
          labels={report.history.map(row => row.label)}
          series={[{ name: 'Samples', color: '#287257', values: report.history.map(row => row.samples) }]} thinLabels />}
        <DataTable caption="Monthly bush measurement history" rows={report.history} rowKey={row => row.start}
          empty="No calendar periods are available."
          columns={[
            { id: 'period', header: 'Period', cell: row => row.start + ' to ' + row.end },
            { id: 'samples', header: 'Samples', cell: row => row.samples },
            { id: 'average', header: 'Mean leaves per sample', cell: row => row.averageLeaves?.toFixed(1) ?? 'Unavailable' },
          ]} />
      </>}
  </Card>
}

function MeasurementGroups({ caption, rows }: { caption: string; rows: z.infer<typeof measurementSummarySchema>[] }) {
  return <DataTable caption={caption} rows={rows} rowKey={row => row.id} empty="No authorized groups in this selection."
    columns={[
      { id: 'name', header: 'Name', cell: row => row.name },
      { id: 'samples', header: 'Samples', cell: row => row.samples },
      { id: 'bushes', header: 'Measured bushes', cell: row => row.bushes },
      { id: 'latest', header: 'Latest measurement', cell: row => row.latestOn ?? 'Unavailable' },
    ]} />
}
