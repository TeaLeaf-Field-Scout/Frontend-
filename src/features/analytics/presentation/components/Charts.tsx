import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useId, type ReactNode } from 'react'
import { Link, type To } from 'react-router'
import { Card } from '@/shared/components'
import { Table } from '../ui/table'
import { cx } from '@/shared/utilities/classNames'
import { DISEASES, type Observation } from '../../domain/models'
import { axisMax, diseaseColors } from './chartTheme'
import styles from './analytics.module.css'

export interface Series {
  name: string
  color: string
  values: number[]
}

/** Whole-number axis steps where possible (12 → 0, 3, 6, 9, 12 rather than 2.4, 4.8 …). */
const tickSteps = (top: number) => [5, 4, 3, 6].find((steps) => Number.isInteger(top / steps)) ?? 5

/** Show every k-th axis label so dense charts stay readable (all values remain in the data table). */
const labelStride = (count: number, maxLabels: number) => Math.max(1, Math.ceil(count / maxLabels))
// When thinned, a label is shown only if a full stride of columns follows it, so it never runs past the chart edge.
const minor = (index: number, stride: number) => stride > 1 && index % stride !== 0

export interface ChartProps {
  title: string
  labels: string[]
  series: Series[]
  max?: number
  line?: boolean
  area?: boolean
  /** Full labels for the accessible description and data table (e.g. week ranges). */
  dataLabels?: string[]
  /** Thin x-axis labels (time axes only; category axes always show every label). */
  thinLabels?: boolean
  wide?: boolean
}

/** Bar or line chart drawn from the records. Every value is also in the "View chart data" table. */
export function Chart({ title, labels, series, max = 15, line = false, area = false, dataLabels, thinLabels = false, wide = false }: ChartProps) {
  const id = useId()
  const yMax = axisMax(series.flatMap((item) => item.values), max)
  const steps = tickSteps(yMax)
  const full = dataLabels ?? labels
  const longLabels = labels.some((label) => label.length > 7)
  const stride = thinLabels ? labelStride(labels.length, longLabels ? 8 : 12) : 1
  const strideSm = thinLabels ? labelStride(labels.length, longLabels ? 4 : 6) : 1
  const roomy = (index: number, step: number) => step === 1 || index + step <= labels.length
  const rows = labels.map((label, index) => ({ label: full[index] ?? label, values: series.map(item => item.values[index] ?? 0) }))

  return (
    <div className={cx(styles.chart, wide && styles.wideChart)}>
      <div className={styles.chartVisual} role="img" aria-labelledby={id}>
        <span id={id} className="tl-visually-hidden">
          {title}. {series.map((item) => `${item.name}: ${full.map((label, index) => `${label} ${item.values[index] ?? 0}`).join(', ')}.`).join(' ')}
        </span>
        <div className={styles.chartY} aria-hidden="true">
          {Array.from({ length: steps + 1 }, (_, index) => (
            <span key={index}>{Number(((yMax * (steps - index)) / steps).toFixed(1))}</span>
          ))}
        </div>
        <div className={styles.chartBody}>
          <div className={cx(styles.chartPlot, 'min-w-0')}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart data={rows} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5ebe5" />
                <XAxis dataKey="label" scale="band" hide />
                <YAxis hide domain={[0, yMax]} tickCount={steps + 1} allowDataOverflow />
                <Tooltip />
                {series.map((item, index) => {
                  const dataKey = (row: (typeof rows)[number]) => row.values[index]
                  if (!line) return <Bar key={item.name} dataKey={dataKey} name={item.name} fill={item.color} maxBarSize={45} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  if (area) return <Area key={item.name} dataKey={dataKey} name={item.name} stroke={item.color} fill={item.color} fillOpacity={0.12} dot={{ r: 3 }} isAnimationActive={false} />
                  return <Line key={item.name} dataKey={dataKey} name={item.name} stroke={item.color} strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
                })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div
            className={cx(styles.chartX, stride > 1 && styles.xThinned, strideSm > 1 && styles.xThinnedSm)}
            style={{ gridTemplateColumns: `repeat(${Math.max(1, labels.length)}, minmax(0,1fr))` }}
            aria-hidden="true"
          >
            {labels.map((label, index) => (
              <span
                key={index}
                className={cx((minor(index, stride) || !roomy(index, stride)) && styles.xMinor, (minor(index, strideSm) || !roomy(index, strideSm)) && styles.xMinorSm)}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {series.length > 1 && (
        <div className={styles.legend}>
          {series.map((item) => (
            <span key={item.name}>
              <i className={styles.swatch} style={{ background: item.color }} />
              {item.name}
            </span>
          ))}
        </div>
      )}
      <details className={styles.chartData}>
        <summary>View chart data</summary>
        <Table>
          <caption className="tl-visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Period / group</th>
              {series.map((item) => (
                <th scope="col" key={item.name}>
                  {item.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((_label, index) => (
              <tr key={index}>
                <th scope="row">{full[index]}</th>
                {series.map((item) => (
                  <td key={item.name}>{item.values[index] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </details>
    </div>
  )
}

/** Card whose whole surface links to a related report (keyboard: the link is a separate tab stop). */
export function NavigableCard({ title, action, to, label, className, children }: { title: string; action?: ReactNode; to: To; label: string; className?: string; children: ReactNode }) {
  return (
    <Card title={title} action={action ? <div className={styles.aboveLink}>{action}</div> : undefined} className={cx(styles.navigable, className)}>
      {children}
      <Link to={to} className={styles.cardLink} aria-label={label} />
    </Card>
  )
}

export function DiseaseDonut({
  observations,
  title = 'Suspected disease distribution',
  to,
  navigationLabel = 'View Disease Distribution',
}: {
  observations: Observation[]
  title?: string
  to?: To
  navigationLabel?: string
}) {
  const counts = DISEASES.map((name) => observations.filter((item) => item.suspectedDisease === name).length)
  const total = observations.length
  const body = (
    <>
      <div className={cx(styles.donut, "relative")} role="img" aria-label={`${total} observations. ${DISEASES.map((name, index) => `${name}: ${counts[index]}`).join(', ')}`}>
        <div className="absolute inset-0" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={total ? DISEASES.map((name, index) => ({ name, value: counts[index] })) : [{ name: 'No observations', value: 1 }]}
                dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
                {total ? DISEASES.map((name, index) => <Cell key={name} fill={diseaseColors[index]} />) : <Cell fill="var(--tl-bg-neutral-soft)" />}
              </Pie>
              {total > 0 && <Tooltip />}
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className={styles.donutLabel}>
          <strong>{total}</strong>
          <span>observations</span>
        </div>
      </div>
      <ul className={styles.diseaseLegend}>
        {DISEASES.map((name, index) => (
          <li key={name}>
            <i className={styles.swatch} style={{ background: diseaseColors[index] }} />
            <span>{name}</span>
            <strong>
              {counts[index]} · {total ? Math.round((counts[index] / total) * 100) : 0}%
            </strong>
          </li>
        ))}
      </ul>
    </>
  )
  return to ? (
    <NavigableCard title={title} to={to} label={navigationLabel}>
      {body}
    </NavigableCard>
  ) : (
    <Card title={title}>{body}</Card>
  )
}
