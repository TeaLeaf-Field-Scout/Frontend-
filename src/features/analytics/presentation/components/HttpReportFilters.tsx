import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { filterError } from '../../domain/selectors'
import { DEFAULT_FILTERS } from '../../domain/models'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Checkbox, SelectField } from '@/shared/components'
import type { FilterOptions, ReportName } from '../../application/reportContracts'
import { PERIOD_OPTIONS } from './chartTheme'
import styles from './analytics.module.css'

const filterFields = z.object({ entries: z.array(z.tuple([z.string(), z.string()])) }).superRefine(({ entries }, context) => {
  const query = new URLSearchParams(entries)
  if (query.get('period') !== 'custom') return
  const message = filterError({ ...DEFAULT_FILTERS, period: 'custom', from: query.get('from') ?? '', to: query.get('to') ?? '' })
  if (message) context.addIssue({ code: 'custom', path: ['entries'], message })
})

const labels = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replaceAll('_', ' ')
const grouping = [
  { value: 'auto', label: 'Automatic' }, { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' },
]

export function HttpReportFilters({ options, name, initial, apply, onReset }: {
  options: FilterOptions; name: ReportName; initial: URLSearchParams; apply: (next: URLSearchParams) => void; onReset?: () => void
}) {
  const { control, handleSubmit, setValue, reset, formState: { errors } } = useForm<z.infer<typeof filterFields>>({
    defaultValues: { entries: Array.from(initial.entries()) },
    resolver: zodResolver(filterFields),
  })
  const errorId = useId()
  const draft = new URLSearchParams(useWatch({ control, name: 'entries' }))
  const get = (key: string, fallback = '') => draft.get(key) ?? fallback
  function update(key: string, value: string, clear?: string) {
    const next = new URLSearchParams(draft)
    if (value || key === 'statuses') next.set(key, value)
    else next.delete(key)
    if (clear) next.delete(clear)
    if (key === 'period' && value !== 'custom') { next.delete('from'); next.delete('to') }
    setValue('entries', Array.from(next.entries()))
  }
  const choices = (data: { id: string; name: string }[], all: string) => [{ value: '', label: all },
    ...data.map(({ id, name: label }) => ({ value: id, label }))]
  const statuses = draft.has('statuses') ? get('statuses').split(',') : options.statuses
  return <form className={styles.filterForm} noValidate onSubmit={handleSubmit(({ entries }) => apply(new URLSearchParams(entries)))}>
    <SelectField label="Estate" value={get('estateId')} options={choices(options.estates, 'All estates')}
      onChange={event => update('estateId', event.target.value, 'divisionId')} />
    <SelectField label="Division" value={get('divisionId')} options={choices(
      options.divisions.filter(item => !get('estateId') || item.estateId === get('estateId')), 'All divisions')}
      onChange={event => update('divisionId', event.target.value)} />
    <SelectField label="Period" value={get('period', '30')} options={PERIOD_OPTIONS.filter(option => options.periods.some(value => value === option.value))}
      onChange={event => update('period', event.target.value)} />
    {get('period') === 'custom' && <div className={styles.dateFields}>
      <label>From<Input required type="date" aria-describedby={errors.entries?.message ? errorId : undefined} value={get('from')} onChange={event => update('from', event.target.value)} /></label>
      <label>To<Input required type="date" aria-describedby={errors.entries?.message ? errorId : undefined} value={get('to')} onChange={event => update('to', event.target.value)} /></label>
    </div>}
    <SelectField label="Disease" value={get('diseaseId')} options={choices(options.diseases, 'All diseases')}
      onChange={event => update('diseaseId', event.target.value)} />
    <label>Division search<Input type="search" value={get('query')} maxLength={100} onChange={event => update('query', event.target.value)} /></label>
    {['dashboard', 'observations', 'suspected-vs-confirmed'].includes(name) &&
      <SelectField label="Time grouping" value={get('granularity', 'auto')} options={grouping}
        onChange={event => update('granularity', event.target.value)} />}
    {(name === 'estates' || name === 'divisions') && <>
      <SelectField label="Sort by" value={get('sort', 'name')} options={[
        { value: 'name', label: 'Name' }, { value: 'totalObservations', label: 'Observations' },
        { value: 'awaitingReview', label: 'Awaiting review' },
        ...name === 'estates' ? [{ value: 'verified', label: 'Verified' }] : [],
      ]} onChange={event => update('sort', event.target.value)} />
      <SelectField label="Sort direction" value={get('direction', 'asc')}
        options={[{ value: 'asc', label: 'Ascending' }, { value: 'desc', label: 'Descending' }]}
        onChange={event => update('direction', event.target.value)} />
    </>}
    {name === 'filters' && <>
      <fieldset className={styles.fieldset}><legend>Review status columns</legend>
        <div className={styles.statusOptions} style={{ gridTemplateRows: "repeat(" + Math.ceil(options.statuses.length / 2) + ", auto)" }}>{options.statuses.map(status =>
          <Checkbox key={status} label={labels(status)} checked={statuses.includes(status)}
            onChange={event => update('statuses', (event.target.checked
              ? [...statuses.filter(Boolean), status] : statuses.filter(value => value !== status)).join(','))} />)}
        </div>
        <p className={styles.help}>Totals include all review statuses.</p>
      </fieldset>
      <SelectField label="Disease measure" value={get('measure', 'suspected')}
        options={options.measures.map(value => ({ value, label: labels(value) }))}
        onChange={event => update('measure', event.target.value)} />
    </>}
    {errors.entries?.message && <p id={errorId} className={styles.fieldError} role="alert">{errors.entries.message}</p>}
    <div className={styles.buttonRow}>
      <Button type="submit">Apply filters</Button>
      <Button type="button" variant="secondary" onClick={() => {
        reset({ entries: [] })
        onReset?.()
        apply(new URLSearchParams())
      }}>Reset filters</Button>
    </div>
  </form>
}
