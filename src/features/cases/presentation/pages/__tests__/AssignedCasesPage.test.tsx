
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

import { describe, expect, it, vi } from 'vitest'

import type { CasesUseCases } from '../../../application/casesUseCases'
import type { CasesWorkspace } from '../../../domain/models'

import { CasesServicesProvider } from '../../services/casesServices'
import type { CasesServices } from '../../services/casesServicesContext'

import { ToastContext } from '@/shared/components/Feedback/toastContext'
import type { ToastApi } from '@/shared/components/Feedback/toastContext'

import { AssignedCasesPage } from '../AssignedCasesPage'

function createTestWrapper() {
  const workspace = {
    cases: [
      {
        id: 'CASE-011',
        referralId: 'REF-011',
        observationId: 'OBS-011',
        estateId: 'EST-001',
        divisionId: 'DIV-002',
        status: 'awaiting_diagnosis',
        version: 1,
        timeline: [],
      },
      {
        id: 'CASE-023',
        referralId: 'REF-023',
        observationId: 'OBS-023',
        estateId: 'EST-002',
        divisionId: 'DIV-005',
        status: 'diagnosed',
        version: 1,
        timeline: [],
      },
    ],
    pendingReferrals: [],
    catalogVersions: [],
    diseases: [],
    notifications: [],
    kpi: {
      totalCases: 2,
      pendingLinkCount: 0,
      awaitingDiagnosisCount: 1,
      diagnosedCount: 1,
      closedCount: 0,
    },
  } as unknown as CasesWorkspace

  const getWorkspace = vi.fn(async () => workspace)
  const exportList = vi.fn(async () => ({ simulated: true }))

  const useCases = {
    getWorkspace,
    exportList,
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
      <MemoryRouter>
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

  return { Wrapper, toast }
}

describe('AssignedCasesPage', () => {
  it('displays assigned cases', async () => {
    const { Wrapper } = createTestWrapper()

    render(
      <Wrapper>
        <AssignedCasesPage />
      </Wrapper>,
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Assigned Cases',
      }),
    ).toBeDefined()

    expect(screen.getByText('CASE-011')).toBeDefined()
    expect(screen.getByText('CASE-023')).toBeDefined()
  })

  it('filters the case table using search', async () => {
    const { Wrapper } = createTestWrapper()

    render(
      <Wrapper>
        <AssignedCasesPage />
      </Wrapper>,
    )

    const search = await screen.findByRole('searchbox', {
      name: 'Search assigned cases',
    })

    fireEvent.change(search, {
      target: { value: 'CASE-011' },
    })

    expect(await screen.findByText('CASE-011')).toBeDefined()

    await waitFor(() => {
      expect(screen.queryByText('CASE-023')).toBeNull()
    })
  })

  it('exports assigned cases', async () => {
    const { Wrapper, toast } = createTestWrapper()

    render(
      <Wrapper>
        <AssignedCasesPage />
      </Wrapper>,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Export' }),
    )

    await waitFor(() => {
      expect(toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          tone: 'success',
        }),
      )
    })
  })
})
