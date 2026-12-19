import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useMatches } from 'react-router'
import { Avatar, Breadcrumbs, DemoDataBadge, SearchInput, usePageBreadcrumbOverride, type BreadcrumbItem } from '@/shared/components'
import { Icon } from '@/shared/design-system'
import type { AccountMenu } from './SidebarAccountMenu'
import type { RouteHandle } from '../routing/routeHandle'
import styles from './TopBar.module.css'

function isRouteHandle(handle: unknown): handle is RouteHandle {
  if (typeof handle !== 'object' || handle === null) return false
  const { breadcrumbs } = handle as RouteHandle
  return Array.isArray(breadcrumbs) || typeof breadcrumbs === 'function'
}

function useBreadcrumbs(): readonly BreadcrumbItem[] {
  const matches = useMatches()
  const { search, state } = useLocation()
  const override = usePageBreadcrumbOverride()
  if (override) return override
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const { handle, params } = matches[index]
    if (isRouteHandle(handle)) {
      return typeof handle.breadcrumbs === 'function' ? handle.breadcrumbs(params, search, state) : handle.breadcrumbs
    }
  }
  return []
}

export interface TopBarProps {
  account?: AccountMenu
  onSearch?: (query: string) => void
  onOpenNotifications?: () => void
  searchPlaceholder?: string
  /** Fixture mode: shows the "Demo data" pill. */
  demo: boolean
  onOpenNavigation?: () => void
  navigationOpen?: boolean
}

export function TopBar({
  account, searchPlaceholder, demo, onOpenNavigation, navigationOpen, onSearch, onOpenNotifications,
}: TopBarProps) {
  const breadcrumbs = useBreadcrumbs()

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('query')
    if (typeof query === 'string') onSearch?.(query)
  }

  return (
    <header className={styles.topBar}>
      {onOpenNavigation && <button type="button" className={styles.mobileMenu} aria-label="Open navigation" aria-controls="mobile-navigation" aria-expanded={navigationOpen} onClick={onOpenNavigation}>Menu</button>}
      <div className={styles.crumbs}>{breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}</div>
      <div className={styles.actions}>
        {onSearch && (
          <form role="search" onSubmit={submitSearch}>
            <SearchInput name="query" label="Search" placeholder={searchPlaceholder} appearance="pill" className={styles.search} />
          </form>
        )}
        {demo && <DemoDataBadge />}
        {onOpenNotifications && (
          <button type="button" className={styles.bell} aria-label="Notifications" onClick={onOpenNotifications}>
            <Icon name="bell" size={19} />
          </button>
        )}
        {account && <ProfileMenu account={account} />}
      </div>
    </header>
  )
}

function ProfileMenu({ account }: { account: AccountMenu }) {
  const { fullName, roleLabel, profileTo, signOut } = account
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function onSignOut() {
    setOpen(false)
    await signOut()
  }

  return (
    <div ref={rootRef} className={styles.profile}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.profileTrigger}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${fullName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={fullName} size={36} />
        <span className={styles.profileText}>
          <span className={styles.profileName}>{fullName}</span>
          <span className={styles.profileRole}>{roleLabel}</span>
        </span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div id={menuId} className={styles.menu}>
          <ul className={styles.menuList}>
            {profileTo && <li>
              <Link to={profileTo} className={styles.menuItem} onClick={() => setOpen(false)}>
                <Icon name="user" size={16} />
                My Profile
              </Link>
            </li>}
            <li>
              <button type="button" className={`${styles.menuItem} ${styles.menuDanger}`} onClick={onSignOut}>
                <Icon name="logout" size={16} />
                Sign out
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}
