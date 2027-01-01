import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ConfirmDiagnosisPage } from '../ConfirmDiagnosisPage'

const { mockUseCaseRecord, mockUseCasesWorkspace } = vi.hoisted(() => ({
  mockUseCaseRecord: vi.fn(),
  mockUseCasesWorkspace: vi.fn(),
}))

vi.mock('../../services/queries', () => ({
  useCaseRecord: mockUseCaseRecord,
  useCasesWorkspace: mockUseCasesWorkspace,
}))

const diagnosis = {
  id: 'DIAG-014',
  diseaseId: 'DIS-001',
  catalogVersion: 2,
  diseaseRevisionId: 'REV-001',
  severity: 'High',
  confirmedSymptomIds: ['SYM-001'],
  clinicalFindings: 'Representative clinical findings.',
  recommendedAction: 'Apply the recommended field management plan.',
  recordedBy: 'EXPERT-001',
  recordedAt: '2026-12-20T10:00:00Z',
}

const caseRecord = {
  id: 'CASE-014',
  referralId: 'REF-014',
  observationId: 'OBS-014',
  estateId: 'EST-002',
  divisionId: 'DIV-001',
  status: 'diagnosed',
  version: 4,
  diagnosis,
  followUpPlan: {
    priority: 'P1',
    dueDate: '2027-01-15',
    notes: 'Inspect affected plants.',
  },
  timeline: [],
}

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
        summary: 'A fungal disease affecting tea leaves.',
        symptoms: [
          {
            id: 'SYM-001',
            name: 'Translucent spots',
          },
        ],
        referenceImages: [],
        updatedAt: '2026-12-01',
        updatedBy: 'EXPERT-001',
      },
      symptoms: [],
      referenceImages: [],
    },
  ],
  notifications: [],
  kpi: {
    totalCases: 1,
    pendingLinkCount: 0,
    awaitingDiagnosisCount: 0,
    diagnosedCount: 1,
    closedCount: 0,
  },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cases/CASE-014/diagnose/confirm']}>
      <Routes>
        <Route
          path="/cases/:caseId/diagnose/confirm"
          element={<ConfirmDiagnosisPage />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ConfirmDiagnosisPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCaseRecord.mockReturnValue({
      data: caseRecord,
      isLoading: false,
      isError: false,
      error: null,
    })

    mockUseCasesWorkspace.mockReturnValue({
      data: workspace,
      isLoading: false,
      isError: false,
      error: null,
    })
  })

  it('displays the saved diagnosis and case details', () => {
    renderPage()

    expect(
      screen.getByRole('heading', {
        name: 'Diagnosis recorded successfully',
      }),
    ).toBeInTheDocument()

    expect(screen.getByText('CASE-014')).toBeInTheDocument()
    expect(screen.getByText('DIAG-014')).toBeInTheDocument()
    expect(screen.getByText('Blister blight')).toBeInTheDocument()
    expect(screen.getByText(/REV-001/)).toBeInTheDocument()

    expect(
      screen.getByText('Representative clinical findings.'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Apply the recommended field management plan.'),
    ).toBeInTheDocument()
  })

  it('displays confirmed symptoms and diagnosis severity', () => {
    renderPage()

    expect(screen.getByText('Translucent spots')).toBeInTheDocument()
    expect(screen.getByText('High')).toBeInTheDocument()
  })

  it('displays the follow-up plan', () => {
    renderPage()

    expect(screen.getByText('Follow-up plan')).toBeInTheDocument()
    expect(screen.getByText('P1')).toBeInTheDocument()
    expect(screen.getByText('Inspect affected plants.')).toBeInTheDocument()
  })

  it('displays a notice when the diagnosis is unavailable', () => {
    mockUseCaseRecord.mockReturnValue({
      data: {
        ...caseRecord,
        diagnosis: undefined,
      },
      isLoading: false,
      isError: false,
      error: null,
    })

    renderPage()

    expect(
      screen.getByRole('heading', {
        name: 'Diagnosis not available',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'View Case details',
      }),
    ).toHaveAttribute('href', '/cases/CASE-014')
  })

  it('uses symptom IDs when symptom names are unavailable', () => {
    mockUseCaseRecord.mockReturnValue({
      data: {
        ...caseRecord,
        diagnosis: {
          ...diagnosis,
          confirmedSymptomIds: ['SYM-UNKNOWN'],
        },
      },
      isLoading: false,
      isError: false,
      error: null,
    })

    renderPage()

    expect(screen.getByText('SYM-UNKNOWN')).toBeInTheDocument()
  })
})