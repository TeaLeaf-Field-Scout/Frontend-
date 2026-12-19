import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '@/shared/design-system'
import styles from './PageHeader.module.css'

export interface PageHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Optional "Back to …" link shown above the title. */
  back?: { to: string; label: string; state?: unknown }
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, back, actions }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.titles}>
        {back && <BackLink to={back.to} state={back.state}>{back.label}</BackLink>}
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  )
}

export function BackLink({ to, state, children }: { to: string; state?: unknown; children: ReactNode }) {
  return (
    <Link to={to} state={state} className={styles.backLink}>
      <Icon name="left" size={14} />
      {children}
    </Link>
  )
}

export interface BreadcrumbItem {
  label: string
  to?: string
  state?: unknown
}

export function Breadcrumbs({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
      <ol>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`}>
              {item.to && !isLast ? (
                <Link to={item.to} state={item.state}>{item.label}</Link>
              ) : (
                <span aria-current={isLast ? 'page' : undefined}>{item.label}</span>
              )}
              {!isLast && (
                <span className={styles.separator}>
                  <Icon name="right" size={14} />
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
