
import type { PropsWithChildren } from 'react'

import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'

import { MemoryRouter } from 'react-router'

import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { CasesUseCases } from '../../../application/casesUseCases'
import type { CasesWorkspace } from '../../../domain/models'

import {
  CasesServicesProvider,
} from '../../services/casesServices'

import type {
  CasesServices,
} from '../../services/casesServicesContext'

import {
  ToastContext,
} from '@/shared/components/Feedback/toastContext'

import type {
  ToastApi,
} from '@/shared/components/Feedback/toastContext'

import { ExpertDashboardPage } from '../ExpertDashboardPage'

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
    notifications: [
      {
        id: 'NOT-001',
        title: 'New referral received',
        createdAt: '2026-10-20',
        read: false,
      },
    ],
    kpi: {
      totalCases: 5,
      pendingLinkCount: 1,
      awaitingDiagnosisCount: 3,
      diagnosedCount: 2,
      closedCount: 0,
    },
  } as unknown as CasesWorkspace

  // Mock the workspace query.
  const getWorkspace = vi.fn(async () => workspace)

  // Mock the notification mutation.
  const markAllNotificationsRead = vi.fn(
    async () => workspace,
  )

  // Mock the application use cases.
  const useCases = {
    getWorkspace,
    markAllNotificationsRead,
  } as unknown as CasesUseCases

  const services: CasesServices = {
    useCases,
    demo: true,
  }

  // Mock the toast notification API.
  const toast: ToastApi = {
    show: vi.fn(() => 'toast-1'),
    dismiss: vi.fn(),
  }

  // Create an isolated React Query client.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  })

  // Provide all required React contexts.
  function Wrapper({ children }: PropsWithChildren) {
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

  return {
    Wrapper,
    toast,
    markAllNotificationsRead,
  }
}

describe('ExpertDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays the dashboard and derived KPI values', async () => {
    const { Wrapper } = createTestWrapper()

    render(
      <Wrapper>
        <ExpertDashboardPage />
      </Wrapper>,
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Expert Dashboard',
      }),
    ).toBeDefined()

    expect(screen.getByText('Total cases')).toBeDefined()
    expect(screen.getAllByText('Awaiting diagnosis')).toHaveLength(2)
    expect(screen.getAllByText('Pending case links')).toHaveLength(2)
    expect(screen.getByText('Case status distribution')).toBeDefined()
    expect(screen.getByText('Needs your attention')).toBeDefined()
    expect(screen.getByText('Awaiting your diagnosis')).toBeDefined()
    expect(screen.getByText('5')).toBeDefined()
  })

  it('displays pending referrals and notifications', async () => {
    const { Wrapper } = createTestWrapper()

    render(
      <Wrapper>
        <ExpertDashboardPage />
      </Wrapper>,
    )

    expect(
      await screen.findByText('REF-014'),
    ).toBeDefined()

    expect(
      screen.getByText('New referral received'),
    ).toBeDefined()
  })

  it('executes the mark all read mutation', async () => {
    const {
      Wrapper,
      toast,
      markAllNotificationsRead,
    } = createTestWrapper()

    render(
      <Wrapper>
        <ExpertDashboardPage />
      </Wrapper>,
    )

    const button = await screen.findByRole('button', {
      name: /mark all read/i,
    })

    fireEvent.click(button)

    await waitFor(() => {
      expect(markAllNotificationsRead).toHaveBeenCalledTimes(1)
    })

    expect(toast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'success',
      }),
    )
  })
})
