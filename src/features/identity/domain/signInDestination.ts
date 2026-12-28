import { safeNextPath } from '@/shared/utilities/safeNextPath'

export const SIGNED_IN_HOME = '/home'
const SIGNED_IN_DESTINATIONS: readonly string[] = [SIGNED_IN_HOME, '/profile', '/forbidden']

export function signInDestination(next: string | null): string {
  const candidate = safeNextPath(next)
  // Role checks stay on the route, including after a direct login.
  const administration = /^\/admin(?:\/(?:users(?:\/[\w-]+(?:\/(?:edit|scope))?)?|(?:estates|divisions)(?:\/[\w-]+)?|device-sessions(?:\/[\w-]+\/recovery)?|security|audit-logs|settings|roles(?:\/[\w-]+)?))?$/
  if (candidate && administration.test(candidate)) return candidate
  return SIGNED_IN_DESTINATIONS.find((path) => path === candidate) ?? SIGNED_IN_HOME
}
