
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router'

import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

import { describe, expect, it, vi } from 'vitest'

import type { CasesUseCases } from '../../../application/casesUseCases'
import type { CasesWorkspace, CaseRecord } from '../../../domain/models'

import { CasesServicesProvider } from '../../services/casesServices'
import type { CasesServices } from '../../services/casesServicesContext'

import { ToastContext } from '@/shared/components/Feedback/toastContext'
import type { ToastApi } from '@/shared/components/Feedback/toastContext'

import { PendingCaseLinkPage } from '../PendingCaseLinkPage'

function LocationDisplay() {
  const location = useLocation()

  return <p data-testid="current-location">{location.pathname}</p>
}

function createTestWrapper() {
  const workspace = {
    cases: [],
    pendingReferrals: [
      {
        referralId: 'REF-014',
        observationId: 'OBS-014',
        estateId: 'EST-002',
        divisionId: 'DIV-005',
        status: 'pending_case_link',
        submittedAt: '2026-10-20',
      },
    ],
    catalogVersions: [],
    diseases: [],
    notifications: [],
    kpi: {
      totalCases: 0,
      pendingLinkCount: 1,
      awaitingDiagnosisCount: 0,
      diagnosedCount: 0,
      closedCount: 0,
    },
  } as unknown as CasesWorkspace

  const getWorkspace = vi.fn(async () => workspace)

  const createdCase = {
    id: 'CASE-100',
    status: 'awaiting_diagnosis',
  } as unknown as CaseRecord

  const linkPendingReferral = vi.fn(async () => createdCase)

  const useCases = {
    getWorkspace,
    linkPendingReferral,
  } as unknown as CasesUseCases

  const services: CasesServices = {
    useCases,
    demo: true,
  }

  const toast: ToastApi = {
    show: vi.fn(() => 'toast-1'),
    dismiss: vi.fn(),
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <MemoryRouter initialEntries={['/cases/referrals/REF-014']}>
        <QueryClientProvider client={queryClient}>
          <CasesServicesProvider services={services}>
            <ToastContext.Provider value={toast}>
              {children}
            </ToastContext.Provider>
          </CasesServicesProvider>
        </QueryClientProvider>
      </MemoryRouter>
    )
  }

  return { Wrapper, linkPendingReferral, toast }
}

describe('PendingCaseLinkPage', () => {
  it('displays the referral information', async () => {
    const { Wrapper } = createTestWrapper()

    render(
      <Wrapper>
        <Routes>
          <Route
            path="/cases/referrals/:referralId"
            element={<PendingCaseLinkPage />}
          />
        </Routes>
      </Wrapper>,
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Link Pending Referral',
      }),
    ).toBeDefined()

    expect(screen.getByText('REF-014')).toBeDefined()
    expect(screen.getByText('OBS-014')).toBeDefined()
  })

  it('links an eligible referral and navigates to the new case', async () => {
    const { Wrapper, linkPendingReferral, toast } =
      createTestWrapper()

    render(
      <Wrapper>
        <Routes>
          <Route
            path="/cases/referrals/:referralId"
            element={<PendingCaseLinkPage />}
          />

          <Route
            path="/cases/:caseId"
            element={<LocationDisplay />}
          />
        </Routes>
      </Wrapper>,
    )

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Link referral to case',
      }),
    )

    await waitFor(() => {
      expect(linkPendingReferral).toHaveBeenCalledTimes(1)
    })

    expect(
      await screen.findByTestId('current-location'),
    ).toHaveTextContent('/cases/CASE-100')

    expect(toast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'success',
      }),
    )
  })
})
