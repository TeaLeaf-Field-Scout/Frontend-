import { SessionContext } from '../../session/sessionContext'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { createAdministration } from '../../../administration'
import { PageBreadcrumbsProvider, ToastProvider } from '@/shared/components'
import type { IdentityAdminPort } from '../../../application/ports'
import { IdentityServicesContext } from '../../services/identityServices'
import { AdminDashboardPage } from './AdminDashboardPage'

async function showDashboard(getDashboard?: IdentityAdminPort['getDashboard']) {
  const identity = createAdministration()
  if (getDashboard) identity.admin.getDashboard = getDashboard
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<MemoryRouter><QueryClientProvider client={client}><IdentityServicesContext.Provider value={identity}>
    <SessionContext.Provider value={{ session: {user:{id:'test',role:'ADMINISTRATOR',fullName:'Test administrator'}, source:'fixtures', signedInAt:'2026-01-01T00:00:00Z'},setSession:()=>{} }}>
    <ToastProvider><PageBreadcrumbsProvider><AdminDashboardPage /></PageBreadcrumbsProvider></ToastProvider></SessionContext.Provider>
  </IdentityServicesContext.Provider></QueryClientProvider></MemoryRouter>)
}

test('shows the Dashboard shell while the read is pending', async () => {
  await showDashboard(() => new Promise(() => {}))
  expect(screen.getByRole('heading', { name: 'Administrator Dashboard' })).toBeVisible()
  expect(screen.getAllByLabelText('Loading', { selector: '[aria-busy=true]' })[0]).toBeVisible()
})

test('shows unavailable administrative data without substituting fixture counts', async () => {
  await showDashboard()
  expect(await screen.findByText('Dashboard counts unavailable.')).toBeVisible()
  expect(screen.queryByText('Total users')).not.toBeInTheDocument()
})
