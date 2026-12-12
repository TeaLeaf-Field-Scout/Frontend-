import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnalyticsContext, analyticsDemo, type AnalyticsServices } from '@/features/analytics'
import { createAnalyticsDemoServices } from '@/features/analytics/fixtures'
import {
  downloadEstateExport, localReporting, localSessionExpired, readHttpReport, readLocalSession, readSyntheticInsights, signOutLocally, type LocalProfile,
} from '@/features/analytics/http'
import { Button, ButtonLink, Card, EmptyState, useToast } from '@/shared/components'
import { AppLayout } from '../layouts/AppLayout'
import { createQueryClient } from '../providers/queryClient'
import type { RoleNavigation } from './navigation'

const sessionKey = ['analytics-local-session'] as const
const reportingServices: AnalyticsServices = { demo: false, readSyntheticInsights, localReports: readHttpReport, localEstateExport: downloadEstateExport }

function DemoShell({ navigation }: { navigation: RoleNavigation }) {
  const [services] = useState(createAnalyticsDemoServices)
  return <AnalyticsContext.Provider value={services}><AppLayout navigation={navigation} demo /></AnalyticsContext.Provider>
}

function ReportingShell({ navigation, profile }: { navigation: RoleNavigation; profile: LocalProfile }) {
  const [client] = useState(() => createQueryClient())
  const sessionClient = useQueryClient()
  const toast = useToast()
  useEffect(() => () => client.clear(), [client])

  async function signOut() {
    try {
      await signOutLocally(profile.csrfToken)
      await sessionClient.cancelQueries({ queryKey: sessionKey })
      sessionClient.setQueryData(sessionKey, null)
    } catch {
      toast.show({ tone: 'error', title: 'Sign-out could not be confirmed. Try again.' })
    }
  }

  return <QueryClientProvider client={client}>
    <AnalyticsContext.Provider value={reportingServices}>
      <AppLayout navigation={navigation} account={{ fullName: profile.name, roleLabel: 'Reporting User', signOut }} />
    </AnalyticsContext.Provider>
  </QueryClientProvider>
}

function SessionGate({ navigation }: { navigation: RoleNavigation }) {
  const client = useQueryClient()
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => readLocalSession(signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  })
  useEffect(() => {
    async function expire() {
      await client.cancelQueries({ queryKey: sessionKey })
      client.setQueryData(sessionKey, null)
    }
    window.addEventListener(localSessionExpired, expire)
    return () => window.removeEventListener(localSessionExpired, expire)
  }, [client])
  if (session.isPending) return <p role="status">Checking your reporting session…</p>
  if (session.isError) return <Card><EmptyState title="Reporting session unavailable"
    message="The server could not verify your session."
    action={<Button onClick={() => { void session.refetch() }}>Retry</Button>} /></Card>
  if (!session.data) return <Navigate to="/login" replace />
  if (!session.data.reporting) return <Card><EmptyState title="Analytics access denied"
    message="Your account does not have reporting access."
    action={<ButtonLink to="/login">Return to login</ButtonLink>} /></Card>
  return <ReportingShell key={session.data.id + ':' + session.data.signedInAt} navigation={navigation} profile={session.data} />
}

export function AnalyticsShell({ demo, navigation }: { demo: boolean; navigation: RoleNavigation }) {
  if (demo && analyticsDemo) return <DemoShell navigation={navigation} />
  if (!demo && localReporting) return <SessionGate navigation={navigation} />
  return <Card><EmptyState title="Analytics sign-in unavailable"
    message="Analytics requires a verified reporting session."
    action={<ButtonLink to="/login">Return to login</ButtonLink>} /></Card>
}
