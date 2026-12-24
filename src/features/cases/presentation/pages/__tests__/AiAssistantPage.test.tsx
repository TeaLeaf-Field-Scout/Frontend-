
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastContext } from '@/shared/components/Feedback/toastContext'
import type { ToastApi } from '@/shared/components/Feedback/toastContext'

import type { CasesWorkspace } from '../../../domain/models'
import { AiAssistantPage } from '../AiAssistantPage'

const { mockUseCasesWorkspace, mockSendPrompt } = vi.hoisted(() => ({
  mockUseCasesWorkspace: vi.fn(),
  mockSendPrompt: vi.fn(),
}))

vi.mock('../../services/queries', () => ({
  useCasesWorkspace: mockUseCasesWorkspace,

  useCasesActions: () => ({
    sendAiPrompt: {
      mutateAsync: mockSendPrompt,
      isPending: false,
    },
  }),
}))

const caseRecord = {
  id: 'CASE-011',
  referralId: 'REF-011',
  observationId: 'OBS-011',
  estateId: 'EST-001',
  divisionId: 'DIV-001',
  status: 'awaiting_diagnosis',
  version: 1,
  suspectedDiseaseId: 'DIS-001',
  timeline: [],
}

const workspace = {
  cases: [caseRecord],

  pendingReferrals: [],

  catalogVersions: [
    {
      id: 'CAT-002',
      versionNumber: 2,
      status: 'Published',
      publishedAt: '2026-12-20T10:00:00.000Z',
    },
  ],

  diseases: [
    {
      id: 'DIS-001',
      code: 'DIS-001',
      name: 'Blister blight',
      status: 'active',
      activeRevision: {
        revisionId: 'REV-001',
        versionNumber: 1,
        name: 'Blister blight',
        summary: 'A common tea disease.',
        symptoms: [],
        referenceImages: [],
        updatedAt: '2026-12-20T10:00:00.000Z',
        updatedBy: 'EXPERT-001',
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
        versionNumber: 1,
        name: 'Grey blight',
        summary: 'A tea leaf disease.',
        symptoms: [],
        referenceImages: [],
        updatedAt: '2026-12-20T10:00:00.000Z',
        updatedBy: 'EXPERT-001',
      },
      symptoms: [],
      referenceImages: [],
    },
  ],

  notifications: [],
  kpi: {},
} as unknown as CasesWorkspace

const toast: ToastApi = {
  show: vi.fn(),
  dismiss: vi.fn(),
}

function renderPage(initialPath = '/cases/assistant') {
  return render(
    <ToastContext.Provider value={toast}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route
            path="/cases/assistant/:diseaseId?"
            element={<AiAssistantPage />}
          />
        </Routes>
      </MemoryRouter>
    </ToastContext.Provider>,
  )
}

describe('AiAssistantPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCasesWorkspace.mockReturnValue({
      data: workspace,
      isPending: false,
      isError: false,
      error: null,
    })

    mockSendPrompt.mockResolvedValue({
      answer: 'Blister blight commonly affects young tea leaves.',
      citations: ['DIS-001', 'REF-BOOK-001'],
      degraded: false,
    })
  })

  it('renders the assistant heading, advisory label, and context selectors', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'AI Assistant' }),
    ).toBeInTheDocument()

    expect(screen.getByText('Advisory only')).toBeInTheDocument()

    expect(screen.getByLabelText('Case')).toBeInTheDocument()
    expect(screen.getByLabelText('Disease')).toBeInTheDocument()

    expect(screen.getByText(/Catalog v2/)).toBeInTheDocument()
  })

  it('preselects a case from the query parameter and uses its suspected disease', async () => {
    renderPage('/cases/assistant?caseId=CASE-011')

    await waitFor(() => {
      expect(screen.getByLabelText('Case')).toHaveValue('CASE-011')
    })

    // The case's suspected disease should also be selected.
    await waitFor(() => {
      expect(screen.getByLabelText('Disease')).toHaveValue('DIS-001')
    })

    expect(
      screen.getByRole('link', { name: /Open\s*CASE-011/ }),
    ).toHaveAttribute('href', '/cases/CASE-011')
  })

  it('sends a prompt and displays the response with a disease citation link', async () => {
    renderPage('/cases/assistant?caseId=CASE-011')

    fireEvent.change(screen.getByLabelText(/Question/), {
      target: {
        value: 'What are the symptoms of blister blight?',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: /Send/ }))

    await waitFor(() => {
      expect(mockSendPrompt).toHaveBeenCalledWith(
        expect.objectContaining({
          caseId: 'CASE-011',
          prompt: 'What are the symptoms of blister blight?',
          idempotencyKey: expect.any(String),
        }),
      )
    })

    expect(
      await screen.findByText(
        'Blister blight commonly affects young tea leaves.',
      ),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'DIS-001' }),
    ).toHaveAttribute('href', '/cases/catalog/DIS-001')

    expect(screen.getByText('REF-BOOK-001')).toBeInTheDocument()
  })

  it('shows the offline fallback label for a degraded response', async () => {
    mockSendPrompt.mockResolvedValue({
      answer: 'This is an offline advisory response.',
      citations: ['DIS-001'],
      degraded: true,
    })

    renderPage()

    fireEvent.change(screen.getByLabelText(/Question/), {
      target: {
        value: 'Give me general disease guidance.',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: /Send/ }))

    expect(
      await screen.findByText('This is an offline advisory response.'),
    ).toBeInTheDocument()

    expect(screen.getByText('Offline fallback')).toBeInTheDocument()
  })
})
