
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CaseEvidencePage } from '../CaseEvidencePage'

const { mockUseCaseRecord, mockUseCasesWorkspace } = vi.hoisted(() => ({
  mockUseCaseRecord: vi.fn(),
  mockUseCasesWorkspace: vi.fn(),
}))

vi.mock('../../services/queries', () => ({
  useCaseRecord: mockUseCaseRecord,
  useCasesWorkspace: mockUseCasesWorkspace,
}))

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/cases/CASE-014/evidence']}>
        <Routes>
          <Route
            path="/cases/:caseId/evidence"
            element={<CaseEvidencePage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const caseRecord = {
  id: 'CASE-014',
  referralId: 'REF-014',
  observationId: 'OBS-014',
  estateId: 'EST-002',
  divisionId: 'DIV-001',
  status: 'awaiting_diagnosis',
  version: 1,
  timeline: [],
}

const disease = {
  id: 'DIS-001',
  code: 'DIS-001',
  name: 'Blister blight',
  status: 'active',
  activeRevision: {
    revisionId: 'REV-001',
    versionNumber: 2,
    name: 'Blister blight',
    summary: 'A fungal disease affecting tea leaves.',
    symptoms: [],
    referenceImages: [],
    updatedAt: '2026-12-01T10:00:00.000Z',
    updatedBy: 'EXPERT-001',
  },
  symptoms: [],
  referenceImages: [],
}

describe('Case Evidence Page', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCaseRecord.mockReturnValue({
      data: caseRecord,
      isLoading: false,
      isError: false,
      error: null,
    })

    mockUseCasesWorkspace.mockReturnValue({
      data: {
        cases: [caseRecord],
        pendingReferrals: [],
        catalogVersions: [],
        diseases: [disease],
        notifications: [],
        kpi: {
          totalCases: 1,
          pendingLinkCount: 0,
          awaitingDiagnosisCount: 1,
          diagnosedCount: 0,
          closedCount: 0,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
    })
  })

  it('displays observation information and unavailable evidence state', () => {
    renderPage()

    expect(screen.getByText('Linked Evidence · CASE-014')).toBeInTheDocument()
    expect(screen.getByText('OBS-014')).toBeInTheDocument()
    expect(screen.getByText('REF-014')).toBeInTheDocument()
    expect(screen.getByText('Evidence unavailable')).toBeInTheDocument()
    expect(screen.getByText('No linked evidence files')).toBeInTheDocument()
  })

  it('displays the selected disease clinical information', () => {
    renderPage()

    expect(screen.getByText('Disease catalog comparator')).toBeInTheDocument()
    expect(
  screen.getByRole('heading', { name: 'Blister blight' }),
).toBeInTheDocument()
    expect(
      screen.getByText('A fungal disease affecting tea leaves.'),
    ).toBeInTheDocument()
    expect(screen.getByText('REV-001')).toBeInTheDocument()
  })

  it('allows the user to select a different catalog disease', () => {
    const secondDisease = {
      ...disease,
      id: 'DIS-002',
      name: 'Grey blight',
      activeRevision: {
        ...disease.activeRevision,
        revisionId: 'REV-002',
        name: 'Grey blight',
        summary: 'A disease causing grey lesions on leaves.',
      },
    }

    mockUseCasesWorkspace.mockReturnValue({
      data: {
        cases: [caseRecord],
        pendingReferrals: [],
        catalogVersions: [],
        diseases: [disease, secondDisease],
        notifications: [],
        kpi: {
          totalCases: 1,
          pendingLinkCount: 0,
          awaitingDiagnosisCount: 1,
          diagnosedCount: 0,
          closedCount: 0,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
    })

    renderPage()

    fireEvent.change(screen.getByLabelText('Catalog disease'), {
      target: { value: 'DIS-002' },
    })

    expect(
      screen.getByText('A disease causing grey lesions on leaves.'),
    ).toBeInTheDocument()
  })
})
