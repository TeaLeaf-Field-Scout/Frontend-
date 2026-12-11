import { useNavigate } from 'react-router'
import { LoginPage } from '@/features/identity/pages'
import { createSignIn } from '@/features/identity'
import { localReporting, signInLocally } from '@/features/analytics/http'
import { signIn } from '../composition/identity'

const localSignIn = createSignIn({ signIn: signInLocally })

export function LoginRoute() {
  const navigate = useNavigate()
  return <LoginPage signIn={localReporting ? async credentials => {
    await localSignIn(credentials)
    await navigate('/analytics', { replace: true })
  } : signIn} />
}
