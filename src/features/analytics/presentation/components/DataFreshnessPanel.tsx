import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/shared/components'
import { Badge } from '../ui/badge'
import styles from './DataFreshnessPanel.module.css'

export function DataFreshnessPanel({ status, checking, error, onRefresh, initiallyExpanded = false, details }: {
  status: string
  checking: boolean
  error: boolean
  onRefresh: () => void
  initiallyExpanded?: boolean
  details?: ReactNode
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(initiallyExpanded)
  return <section className={styles.panel} aria-label="Dataset freshness" data-freshness-panel>
    <div className={styles.summary}>
      <p role="status"><Badge variant="secondary">Dataset freshness</Badge> {checking ? 'Checking reporting data…' : status}</p>
      <div className={styles.actions}>
        <Button variant="secondary" icon="refresh" disabled={checking} onClick={onRefresh}>Refresh reporting data</Button>
        {details && <Button variant="secondary" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Hide freshness details' : 'View freshness details'}
        </Button>}
      </div>
    </div>
    {error && <p role="alert">Dataset freshness could not be checked. Refresh reporting data to retry.</p>}
    {details && <section id={id} hidden={!expanded} aria-label="Data Freshness details" className={styles.details}>
      {expanded && details}
    </section>}
  </section>
}
