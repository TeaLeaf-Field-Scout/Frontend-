import { Card } from '@/shared/components'
import styles from './AssignmentRead.module.css'

/** Receives recorded lines only after the parent resolves a scoped Assignment. */
export function AssignmentActivity({ entries }: { entries?: readonly string[] | null }) {
  const recorded = entries?.filter((entry) => entry.trim())
  return (
    <Card title="Activity">
      {recorded?.length
        ? <ol className={styles.activity} aria-label="Recorded assignment activity">
          {recorded.map((entry, index) => <li key={index}>{entry}</li>)}
        </ol>
        : <p className={styles.note}>No activity recorded.</p>}
    </Card>
  )
}
