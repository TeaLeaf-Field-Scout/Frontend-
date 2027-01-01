
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RecordDiagnosisPage } from '../RecordDiagnosisPage'

const { mockUseCaseRecord, mockUseCasesWorkspace, mockMutateAsync } =
  vi.hoisted(() => ({
    mockUseCaseRecord: vi.fn(),
    mockUseCasesWorkspace: vi.fn(),
    mockMutateAsync: vi.fn(),
  }))

vi.mock('../../services/queries', () => ({
  useCaseRecord: mockUseCaseRecord,
  useCasesWorkspace: mockUseCasesWorkspace,
  useCasesActions: () => ({
    recordDiagnosis: {
      mutateAsync: mockMutateAsync,
      isPending: false,
    },
  }),
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cases/CASE-014/diagnose']}>
      <Routes>
        <Route
          path="/cases/:caseId/diagnose"
          element={<RecordDiagnosisPage />}
        />
        <Route
          path="/cases/CASE-014/diagnose/confirm"
          element={<h1>Diagnosis confirmation page</h1>}
        />
      </Routes>
    </MemoryRouter>,
  )
}

const caseRecord = {
  id: 'CASE-014',
  referralId: 'REF-014',
  observationId: 'OBS-014',
  estateId: 'EST-002',
  divisionId: 'DIV-001',
  status: 'awaiting_diagnosis',
  version: 3,
  suspectedDiseaseId: 'DIS-001',
  timeline: [],
}

const blisterBlight = {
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
        description: 'Small translucent spots on young leaves.',
      },
      {
        id: 'SYM-002',
        name: 'Leaf lesions',
        description: 'Lesions on affected leaves.',
      },
    ],
    referenceImages: [],
    updatedAt: '2026-12-01T10:00:00.000Z',
    updatedBy: 'EXPERT-001',
  },
  symptoms: [],
  referenceImages: [],
}

const greyBlight = {
  ...blisterBlight,
  id: 'DIS-002',
  code: 'DIS-002',
  name: 'Grey blight',
  activeRevision: {
    ...blisterBlight.activeRevision,
    revisionId: 'REV-002',
    name: 'Grey blight',
    summary: 'A disease causing grey lesions on leaves.',
    symptoms: [],
  },
}

const inactiveDisease = {
  ...blisterBlight,
  id: 'DIS-003',
  code: 'DIS-003',
  name: 'Inactive disease',
  status: 'inactive',
}

describe('RecordDiagnosisPage', () => {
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
        diseases: [blisterBlight, greyBlight, inactiveDisease],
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

    mockMutateAsync.mockResolvedValue(caseRecord)
  })

  it('displays case information and active disease details', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Record diagnosis' }),
    ).toBeInTheDocument()

    expect(screen.getByText('CASE-014')).toBeInTheDocument()
    expect(screen.getByText('OBS-014')).toBeInTheDocument()
    expect(screen.getByText('EST-002')).toBeInTheDocument()

    expect(screen.getByText('A fungal disease affecting tea leaves.'))
      .toBeInTheDocument()

    expect(screen.getByLabelText('Catalog disease')).toHaveValue('DIS-001')
  })

  it('only displays active catalog diseases', () => {
    renderPage()

    const diseaseSelect = screen.getByLabelText('Catalog disease')

    expect(diseaseSelect).toContainHTML('Blister blight')
    expect(diseaseSelect).toContainHTML('Grey blight')
    expect(diseaseSelect).not.toContainHTML('Inactive disease')
  })

  it('allows selecting symptoms and changing the catalog disease', () => {
    renderPage()

    const firstSymptom = screen.getByRole('checkbox', {
      name: /Translucent spots/,
    })

    fireEvent.click(firstSymptom)

    expect(firstSymptom).toBeChecked()

    fireEvent.change(screen.getByLabelText('Catalog disease'), {
      target: { value: 'DIS-002' },
    })

    expect(screen.getByText('A disease causing grey lesions on leaves.'))
      .toBeInTheDocument()

    expect(
      screen.queryByRole('checkbox', { name: /Translucent spots/ }),
    ).not.toBeInTheDocument()
  })

  it('records the diagnosis and navigates to confirmation', async () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Translucent spots/,
      }),
    )

    fireEvent.change(screen.getByLabelText('Severity'), {
      target: { value: 'High' },
    })

    fireEvent.change(screen.getByLabelText('Clinical findings'), {
      target: { value: '  Representative clinical findings.  ' },
    })

    fireEvent.change(screen.getByLabelText('Recommended action'), {
      target: { value: '  Apply the recommended field management plan.  ' },
    })

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Add follow-up plan/,
      }),
    )

    fireEvent.change(screen.getByLabelText('Follow-up priority'), {
      target: { value: 'P1' },
    })

    fireEvent.change(screen.getByLabelText('Due date'), {
      target: { value: '2027-01-15' },
    })

    fireEvent.change(screen.getByLabelText('Follow-up notes'), {
      target: { value: '  Inspect affected plants.  ' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Record diagnosis' }),
    )

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          caseId: 'CASE-014',
          diseaseId: 'DIS-001',
          severity: 'High',
          confirmedSymptomIds: ['SYM-001'],
          clinicalFindings: 'Representative clinical findings.',
          recommendedAction: 'Apply the recommended field management plan.',
          followUpPlan: {
            priority: 'P1',
            dueDate: '2027-01-15',
            notes: 'Inspect affected plants.',
          },
          expectedVersion: 3,
          idempotencyKey: expect.any(String),
        }),
      )
    })

    expect(
      await screen.findByRole('heading', {
        name: 'Diagnosis confirmation page',
      }),
    ).toBeInTheDocument()
  })

  it('displays an error when recording the diagnosis fails', async () => {
    mockMutateAsync.mockRejectedValue(
      new Error('Unable to save diagnosis.'),
    )

    renderPage()

    fireEvent.change(screen.getByLabelText('Clinical findings'), {
      target: { value: 'Observed findings.' },
    })

    fireEvent.change(screen.getByLabelText('Recommended action'), {
      target: { value: 'Monitor affected plants.' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Record diagnosis' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to save diagnosis.')

    expect(mockMutateAsync).toHaveBeenCalledTimes(1)
  })

  it('prevents diagnosis recording for a case that is not awaiting diagnosis', () => {
    mockUseCaseRecord.mockReturnValue({
      data: {
        ...caseRecord,
        status: 'diagnosed',
      },
      isLoading: false,
      isError: false,
      error: null,
    })

    renderPage()

    expect(
      screen.getByRole('heading', {
        name: 'Diagnosis cannot be recorded',
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Record diagnosis',
      }),
    ).not.toBeInTheDocument()

    expect(mockMutateAsync).not.toHaveBeenCalled()
  })
})

