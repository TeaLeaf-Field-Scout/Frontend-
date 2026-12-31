import type { IconName } from '@/shared/design-system'

export interface NavItem {
  label: string
  to: string
  icon: IconName
  /**
   * Match the path exactly (each role's dashboard). Other items stay active on nested
   * routes, e.g. Users on `/admin/users/new` and `/admin/users/:userId`.
   */
  end?: boolean
  /**
   * Other path prefixes that belong to this item's workflow and keep it highlighted, for
   * screens that have no sidebar entry of their own (e.g. the Correction Queue under Observation Review).
   */
  activePaths?: readonly string[]
}

export interface NavGroup {
  /** Section heading, shown in upper case in the expanded sidebar. */
  label: string
  items: readonly NavItem[]
}

export interface RoleNavigation {
  groups: readonly NavGroup[]
  /** Top-bar search placeholder for this role, as written in Figma. */
  searchPlaceholder?: string
}

const ACCOUNT: NavGroup = { label: 'Account', items: [{ label: 'My Profile', to: '/profile', icon: 'user' }] }

export const ADMIN_NAVIGATION: RoleNavigation = {
    searchPlaceholder: 'Search observations, cases, users',
    groups: [
      { label: 'Overview', items: [{ label: 'Dashboard', to: '/admin', icon: 'home', end: true }] },
      {
        label: 'Organization Management',
        items: [
          { label: 'Users', to: '/admin/users', icon: 'users' },
          { label: 'Estates', to: '/admin/estates', icon: 'map' },
          { label: 'Divisions', to: '/admin/divisions', icon: 'layers' },
        ],
      },
      {
        label: 'Security & Governance',
        items: [
          { label: 'Active Sessions', to: '/admin/device-sessions', icon: 'phone' },
          { label: 'Security Center', to: '/admin/security', icon: 'lock' },
          { label: 'Audit Logs', to: '/admin/audit-logs', icon: 'file' },
        ],
      },
      { label: 'Enterprise Configuration', items: [{ label: 'System Settings', to: '/admin/settings', icon: 'columns' }] },
      ACCOUNT,
    ],
  }
