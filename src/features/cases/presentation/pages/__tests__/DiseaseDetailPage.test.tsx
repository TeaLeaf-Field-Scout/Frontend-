import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DiseaseDetailPage } from '../DiseaseDetailPage'

const {
  mockUseCatalogDisease,
  mockUseCasesWorkspace,
  mockSaveDraft,
  mockDeactivateDisease,
} = vi.hoisted(() => ({
  mockUseCatalogDisease: vi.fn(),
  mockUseCasesWorkspace: vi.fn(),
  mockSaveDraft: vi.fn(),
  mockDeactivateDisease: vi.fn(),
}))

vi.mock('../../services/queries', () => ({
  useCatalogDisease: mockUseCatalogDisease,
  useCasesWorkspace: mockUseCasesWorkspace,
  useCasesActions: () => ({
    saveCatalogDraft: {
      mutateAsync: mockSaveDraft,
      isPending: false,
    },
    deactivateDisease: {
      mutateAsync: mockDeactivateDisease,
      isPending: false,
    },
  }),
}))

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
    symptoms: [
      {
        id: 'SYM-001',
        name: 'Leaf spots',
        description: 'Small spots on tea leaves.',
      },
      {
        id: 'SYM-002',
        name: 'Leaf lesions',
        description: 'Lesions on affected leaves.',
      },
    ],
    referenceImages: [],
    updatedAt: '2026-12-01T10:00:00Z',
    updatedBy: 'EXPERT-001',
  },
  draftRevision: undefined,
  symptoms: [],
  referenceImages: [],
}

const linkedCase = {
  id: 'CASE-014',
  referralId: 'REF-014',
  observationId: 'OBS-014',
  estateId: 'EST-002',
  divisionId: 'DIV-001',
  status: 'diagnosed',
  version: 3,
  diagnosis: {
    id: 'DIAG-014',
    diseaseId: 'DIS-001',
    catalogVersion: 2,
    diseaseRevisionId: 'REV-001',
    severity: 'High',
    confirmedSymptomIds: ['SYM-001'],
    clinicalFindings: 'Representative findings.',
    recommendedAction: 'Monitor affected plants.',
    recordedBy: 'EXPERT-001',
    recordedAt: '2026-12-10T10:00:00Z',
  },
  timeline: [],
}

const unrelatedCase = {
  ...linkedCase,
  id: 'CASE-015',
  diagnosis: {
    ...linkedCase.diagnosis,
    id: 'DIAG-015',
    diseaseId: 'DIS-002',
  },
}

const workspace = {
  cases: [linkedCase, unrelatedCase],
  pendingReferrals: [],
  catalogVersions: [],
  diseases: [disease],
  notifications: [],
  kpi: {
    totalCases: 2,
    pendingLinkCount: 0,
    awaitingDiagnosisCount: 0,
    diagnosedCount: 2,
    closedCount: 0,
  },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cases/catalog/DIS-001']}>
      <Routes>
        <Route
          path="/cases/catalog/:diseaseId"
          element={<DiseaseDetailPage />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('DiseaseDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCatalogDisease.mockReturnValue({
      data: disease,
      isPending: false,
      isLoading: false,
      isError: false,
      error: null,
    })

    mockUseCasesWorkspace.mockReturnValue({
      data: workspace,
      isPending: false,
      isLoading: false,
      isError: false,
      error: null,
    })

    mockSaveDraft.mockResolvedValue(disease)

    mockDeactivateDisease.mockResolvedValue({
      ...disease,
      status: 'inactive',
    })
  })

  it('displays the clinical profile and disease information', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Blister blight' }),
    ).toBeInTheDocument()

    // Disease ID and Code both display DIS-001.
    expect(screen.getAllByText('DIS-001')).toHaveLength(2)

    expect(screen.getByText('REV-001')).toBeInTheDocument()

    expect(
      screen.getByText('A fungal disease affecting tea leaves.'),
    ).toBeInTheDocument()

    expect(screen.getByText('Active')).toBeInTheDocument()
  })

  it('displays the disease symptoms', () => {
    renderPage()

    expect(screen.getByText('Symptoms')).toBeInTheDocument()
    expect(screen.getByText('SYM-001')).toBeInTheDocument()
    expect(screen.getByText('Leaf spots')).toBeInTheDocument()
    expect(screen.getByText('Leaf lesions')).toBeInTheDocument()
  })

  it('displays only cases linked to this disease', () => {
    renderPage()

    expect(
      screen.getByRole('link', { name: 'CASE-014' }),
    ).toHaveAttribute('href', '/cases/CASE-014')

    expect(
      screen.queryByRole('link', { name: 'CASE-015' }),
    ).not.toBeInTheDocument()
  })

  it('saves an edited disease draft', async () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Draft' }),
    )

    const dialog = screen.getByRole('dialog')

    fireEvent.change(
      within(dialog).getByRole('textbox', {
        name: /Disease name/,
      }),
      {
        target: { value: 'Blister blight updated' },
      },
    )

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Save Draft',
      }),
    )

    await waitFor(() => {
      expect(mockSaveDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          diseaseId: 'DIS-001',
          name: 'Blister blight updated',
          summary: 'A fungal disease affecting tea leaves.',
          expectedVersion: 2,
          idempotencyKey: expect.any(String),
        }),
      )
    })
  })

  it('deactivates an active disease with a reason', async () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('button', { name: 'Deactivate' }),
    )

    const dialog = screen.getByRole('dialog')

    fireEvent.change(
      within(dialog).getByRole('textbox', {
        name: /Reason for deactivation/,
      }),
      {
        target: {
          value: 'Catalog information has been superseded.',
        },
      },
    )

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Confirm Deactivation',
      }),
    )

    await waitFor(() => {
      expect(mockDeactivateDisease).toHaveBeenCalledWith(
        expect.objectContaining({
          diseaseId: 'DIS-001',
          reason: 'Catalog information has been superseded.',
          expectedVersion: 2,
          idempotencyKey: expect.any(String),
        }),
      )
    })
  })

  it('does not show Deactivate for an inactive disease', () => {
    mockUseCatalogDisease.mockReturnValue({
      data: {
        ...disease,
        status: 'inactive',
      },
      isPending: false,
      isLoading: false,
      isError: false,
      error: null,
    })

    renderPage()

    expect(
      screen.queryByRole('button', { name: 'Deactivate' }),
    ).not.toBeInTheDocument()
  })
})