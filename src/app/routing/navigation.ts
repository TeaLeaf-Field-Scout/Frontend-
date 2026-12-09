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
