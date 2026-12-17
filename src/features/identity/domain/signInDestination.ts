import { safeNextPath } from '@/shared/utilities/safeNextPath'

export const SIGNED_IN_HOME = '/home'
const SIGNED_IN_DESTINATIONS: readonly string[] = [SIGNED_IN_HOME]

export function signInDestination(next: string | null): string {
  const candidate = safeNextPath(next)
  // Home is currently the only protected destination implemented in this checkout.
  return SIGNED_IN_DESTINATIONS.find((path) => path === candidate) ?? SIGNED_IN_HOME
}
