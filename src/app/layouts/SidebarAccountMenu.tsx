import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, type LinkProps } from 'react-router'
import { Avatar } from '@/shared/components'
import { Icon } from '@/shared/design-system'
import { cx } from '@/shared/utilities/classNames'
import styles from './Sidebar.module.css'

export interface AccountMenu {
  fullName: string
  roleLabel: string
  profileTo?: LinkProps['to']
  passwordLink?: Pick<LinkProps, 'to' | 'state'>
  signOut: () => Promise<void>
}

export interface SidebarAccountMenuProps {
  account: AccountMenu
  collapsed: boolean
  onNavigate?: () => void
}

/**
 * The signed-in employee's card at the foot of the sidebar, with a compact account menu.
 * The menu is closed by default and closes on outside interaction, Escape, navigation and
 * sign-out. The feature supplies the account details and sign-out action.
 */
export function SidebarAccountMenu({ account, collapsed, onNavigate }: SidebarAccountMenuProps) {
  const location = useLocation()
  // Tied to the location it was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === location.key
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const { fullName, roleLabel, profileTo, passwordLink, signOut } = account

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpenOn(null)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpenOn(null)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function onSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } finally {
      setOpenOn(null)
      setSigningOut(false)
    }
    onNavigate?.()
  }

  function close() {
    setOpenOn(null)
    onNavigate?.()
  }

  return (
    <div ref={rootRef} className={styles.account}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.accountTrigger}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${fullName}, ${roleLabel}`}
        title={collapsed ? `${fullName} · ${roleLabel}` : undefined}
        onClick={() => setOpenOn(open ? null : location.key)}
      >
        <span className={styles.avatarWrap}>
          <Avatar name={fullName} size={collapsed ? 40 : 42} />
        </span>
        {!collapsed && (
          <>
            <span className={styles.accountText}>
              <span className={styles.accountName}>{fullName}</span>
              <span className={styles.accountRole}>{roleLabel}</span>
            </span>
            <span className={cx(styles.accountChevron, open && styles.accountChevronOpen)}>
              <Icon name="down" size={18} />
            </span>
          </>
        )}
      </button>

      {open && (
        <div id={menuId} className={cx(styles.accountMenu, collapsed && styles.accountMenuSide)}>
          {collapsed && (
            <p className={styles.accountMenuHeader}>
              <span className={styles.accountName}>{fullName}</span>
              <span className={styles.accountRole}>{roleLabel}</span>
            </p>
          )}
          <ul className={styles.accountList}>
            {profileTo && <li>
              <Link to={profileTo} className={styles.accountItem} onClick={close}>
                <Icon name="user" size={18} />
                View Profile
              </Link>
            </li>}
            {passwordLink && (
              <li>
                <Link {...passwordLink} className={styles.accountItem} onClick={close}>
                  <Icon name="lock" size={18} />
                  Change Password
                </Link>
              </li>
            )}
            <li className={styles.accountSeparator} role="presentation" />
            <li>
              <button
                type="button"
                className={cx(styles.accountItem, styles.accountDanger)}
                onClick={() => void onSignOut()}
                disabled={signingOut}
              >
                <Icon name="logout" size={18} />
                {signingOut ? 'Signing out…' : 'Sign Out'}
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}
