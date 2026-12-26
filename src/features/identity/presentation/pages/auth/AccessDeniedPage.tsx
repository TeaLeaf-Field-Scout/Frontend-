import { ButtonLink, PageHeader } from '@/shared/components'
import { SIGNED_IN_HOME } from '../../../domain/signInDestination'

export function AccessDeniedPage() {
  return <PageHeader
    title="Access denied"
    subtitle="You do not have permission to access this page."
    actions={<ButtonLink to={SIGNED_IN_HOME} variant="secondary">Go home</ButtonLink>}
  />
}
