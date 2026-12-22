import { ADMIN_NAVIGATION } from './navigation'
import { Button, PageHeader } from '@/shared/components'
import { ROLE_LABELS } from '@/shared/types'
import { SIGNED_IN_HOME, useSession } from '@/features/identity'
import { AppLayout } from '../layouts/AppLayout'
import type { RoleNavigation } from './navigation'
import { reviewPreviewNavigation } from './reviewPreview'

const title = 'TeaLeaf Field Scout'
const navigation: RoleNavigation = {
  groups: [
    { label: 'Overview', items: [{ label: 'Home', to: SIGNED_IN_HOME, icon: 'home', end: true }] },
    ...(import.meta.env.DEV ? reviewPreviewNavigation.groups : []),
  ],
}

export function SessionShell() {
  const { session } = useSession()
  const menu = session?.user.role === 'ADMINISTRATOR'
    ? { ...ADMIN_NAVIGATION, groups: [...ADMIN_NAVIGATION.groups, ...navigation.groups] }
    : navigation
  return <AppLayout navigation={menu} demo={session?.source === 'fixtures'} />
}

export function HomePage() {
  const { session, setSession } = useSession()
  return (
    <PageHeader
      title={title}
      subtitle={session ? ROLE_LABELS[session.user.role] : undefined}
      actions={<Button variant="secondary" onClick={() => setSession(null)}>Sign Out</Button>}
    />
  )
}
