
import type { PropsWithChildren } from 'react'

import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'

import {
  MemoryRouter,
  Route,
  Routes,
} from 'react-router'

import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type {
  CasesUseCases,
} from '../../../application/casesUseCases'

import type {
  CaseRecord,
  CasesWorkspace,
} from '../../../domain/models'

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

import { CaseDetailPage } from '../CaseDetailPage'

function createTestEnvironment(status: 'awaiting_diagnosis' | 'diagnosed') {
  const caseRecord = {
    id: 'CASE-006',
    referralId: 'REF-006',
    observationId: 'OBS-006',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    status,
    version: 3,
    suspectedDiseaseId: 'DIS-001',
    diagnosis:
      status === 'diagnosed'
        ? {
            id: 'DIAG-006',
            diseaseId: 'DIS-002',
            catalogVersion: 2,
            diseaseRevisionId: 'REV-002',
            severity: 'High',
            confirmedSymptomIds: [],
            clinicalFindings: 'Representative clinical findings.',
            recommendedAction: 'Apply the recommended field management plan.',
            recordedBy: 'USER-001',
            recordedAt: '2026-10-20T03:30:00Z',
          }
        : undefined,
    timeline: [
      {
        id: 'EVENT-001',
        type: 'case_created',
        occurredAt: '2026-10-20T03:30:00Z',
        summary: 'Case created',
      },
    ],
  } as unknown as CaseRecord

  const workspace = {
    cases: [caseRecord],
    pendingReferrals: [],
    catalogVersions: [],
    diseases: [
      {
        id: 'DIS-001',
        code: 'DIS-001',
        name: 'Blister blight',
        status: 'active',
        activeRevision: {
          revisionId: 'REV-001',
          versionNumber: 2,
          name: 'Blister blight',
          summary: 'Test disease summary.',
          symptoms: [],
          referenceImages: [],
          updatedAt: '2026-10-20',
          updatedBy: 'USER-001',
        },
        symptoms: [],
        referenceImages: [],
      },
      {
        id: 'DIS-002',
        code: 'DIS-002',
        name: 'Grey blight',
        status: 'active',
        activeRevision: {
          revisionId: 'REV-002',
          versionNumber: 2,
          name: 'Grey blight',
          summary: 'Test disease summary.',
          symptoms: [],
          referenceImages: [],
          updatedAt: '2026-10-20',
          updatedBy: 'USER-001',
        },
        symptoms: [],
        referenceImages: [],
      },
    ],
    notifications: [],
    kpi: {
      totalCases: 1,
      pendingLinkCount: 0,
      awaitingDiagnosisCount: status === 'awaiting_diagnosis' ? 1 : 0,
      diagnosedCount: status === 'diagnosed' ? 1 : 0,
      closedCount: 0,
    },
  } as unknown as CasesWorkspace

  const getCase = vi.fn(async () => caseRecord)
  const getWorkspace = vi.fn(async () => workspace)

  const closeCase = vi.fn(async () => ({
    ...caseRecord,
    status: 'closed',
  }))

  const useCases = {
    getCase,
    getWorkspace,
    closeCase,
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
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  })

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <MemoryRouter initialEntries={['/cases/CASE-006']}>
        <QueryClientProvider client={queryClient}>
          <CasesServicesProvider services={services}>
            <ToastContext.Provider value={toast}>
              <Routes>
                <Route path="/cases/:caseId" element={children} />
              </Routes>
            </ToastContext.Provider>
          </CasesServicesProvider>
        </QueryClientProvider>
      </MemoryRouter>
    )
  }

  return {
    Wrapper,
    closeCase,
    toast,
  }
}

describe('CaseDetailPage', () => {
  it('displays Case metadata and lifecycle', async () => {
    const { Wrapper } = createTestEnvironment('awaiting_diagnosis')

    render(
      <Wrapper>
        <CaseDetailPage />
      </Wrapper>,
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Case CASE-006',
      }),
    ).toBeDefined()

    expect(screen.getByText('REF-006')).toBeDefined()
    expect(screen.getByText('OBS-006')).toBeDefined()
    expect(screen.getByText('Case created')).toBeDefined()
    expect(screen.getByText('Blister blight')).toBeDefined()
  })

  it('hides Close Case when the Case is awaiting diagnosis', async () => {
    const { Wrapper } = createTestEnvironment('awaiting_diagnosis')

    render(
      <Wrapper>
        <CaseDetailPage />
      </Wrapper>,
    )

    await screen.findByRole('heading', {
      name: 'Case CASE-006',
    })

    expect(
      screen.queryByRole('button', {
        name: 'Close Case',
      }),
    ).toBeNull()
  })

  it('confirms and closes a diagnosed Case', async () => {
    const { Wrapper, closeCase, toast } =
      createTestEnvironment('diagnosed')

    render(
      <Wrapper>
        <CaseDetailPage />
      </Wrapper>,
    )

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Close Case',
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Confirm close',
      }),
    )

    await waitFor(() => {
      expect(closeCase).toHaveBeenCalledWith(
        'CASE-006',
        expect.objectContaining({
          idempotencyKey: expect.any(String),
          expectedVersion: 3,
        }),
      )
    })

    expect(toast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'success',
      }),
    )
  })
})
