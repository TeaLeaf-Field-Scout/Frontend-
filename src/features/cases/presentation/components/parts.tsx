import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/shared/components'
import styles from './cases.module.css'

const PERSON_AVATAR_SIZE = 28

/** Monospaced navigation link to a Case, Referral, or Disease record. */
export function CaseIdLink({
  to,
  state,
  children,
}: {
  to: string
  state?: unknown
  children: ReactNode
}) {
  return (
    <Link to={to} state={state} className={styles.idLink}>
      {children}
    </Link>
  )
}

/** Two-column key-value metadata definition list. */
export function CaseFields({
  items,
}: {
  items: ReadonlyArray<{
    label: string
    value: ReactNode
  }>
}) {
  return (
    <dl className={styles.fields}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Displays a user's initials avatar alongside their display name. */
export function CasePerson({ name }: { name: string }) {
  return (
    <span className={styles.person}>
      <Avatar name={name} size={PERSON_AVATAR_SIZE} />
      <span>{name}</span>
    </span>
  )
}
