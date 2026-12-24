import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CaseHistoryPage } from '../CaseHistoryPage'

const { mockUseCasesWorkspace } = vi.hoisted(() => ({
  mockUseCasesWorkspace: vi.fn(),
}))

vi.mock('../../services/queries', () => ({
  useCasesWorkspace: mockUseCasesWorkspace,
}))

const diagnosedCase = {
  id: 'CASE-011',
  referralId: 'REF-011',
  observationId: 'OBS-011',
  estateId: 'EST-001',
  divisionId: 'DIV-001',
  status: 'diagnosed',
  version: 3,
  diagnosis: {
    id: 'DIAG-011',
    diseaseId: 'DIS-001',
    catalogVersion: 2,
    diseaseRevisionId: 'REV-001',
    severity: 'High',
    confirmedSymptomIds: ['SYM-001'],
    clinicalFindings: 'Representative clinical findings.',
    recommendedAction: 'Monitor affected plants.',
    recordedBy: 'EXPERT-001',
    recordedAt: '2026-12-10T10:00:00Z',
  },
  timeline: [],
}

const closedCase = {
  id: 'CASE-014',
  referralId: 'REF-014',
  observationId: 'OBS-014',
  estateId: 'EST-002',
  divisionId: 'DIV-002',
  status: 'closed',
  version: 4,
  diagnosis: {
    id: 'DIAG-014',
    diseaseId: 'DIS-002',
    catalogVersion: 3,
    diseaseRevisionId: 'REV-003',
    severity: 'Moderate',
    confirmedSymptomIds: ['SYM-002'],
    clinicalFindings: 'Grey lesions observed.',
    recommendedAction: 'Continue field monitoring.',
    recordedBy: 'EXPERT-001',
    recordedAt: '2026-12-15T09:00:00Z',
  },
  timeline: [],
}

const awaitingCase = {
  id: 'CASE-020',
  referralId: 'REF-020',
  observationId: 'OBS-020',
  estateId: 'EST-001',
  divisionId: 'DIV-003',
  status: 'awaiting_diagnosis',
  version: 1,
  suspectedDiseaseId: 'DIS-001',
  timeline: [],
}

const workspace = {
  cases: [diagnosedCase, closedCase, awaitingCase],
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
        symptoms: [],
        referenceImages: [],
        updatedAt: '2026-12-01',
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
        revisionId: 'REV-003',
        versionNumber: 3,
        name: 'Grey blight',
        summary: 'A disease causing grey lesions.',
        symptoms: [],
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
    totalCases: 3,
    pendingLinkCount: 0,
    awaitingDiagnosisCount: 1,
    diagnosedCount: 1,
    closedCount: 1,
  },
}

function renderPage() {
  return render(
    <MemoryRouter>
      <CaseHistoryPage />
    </MemoryRouter>,
  )
}

describe('CaseHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCasesWorkspace.mockReturnValue({
      data: workspace,
      isPending: false,
      isLoading: false,
      isError: false,
      error: null,
    })
  })

  it('displays diagnosed and closed cases only', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Case History' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'CASE-011' }),
    ).toHaveAttribute('href', '/cases/CASE-011')

    expect(
      screen.getByRole('link', { name: 'CASE-014' }),
    ).toHaveAttribute('href', '/cases/CASE-014')

    expect(
      screen.queryByRole('link', { name: 'CASE-020' }),
    ).not.toBeInTheDocument()

    expect(screen.getByText('Showing 2 of 2 Cases')).toBeInTheDocument()
  })

  it('displays confirmed diseases and pinned catalog versions', () => {
    renderPage()

    expect(
      screen.getByRole('link', { name: 'Blister blight' }),
    ).toHaveAttribute('href', '/cases/catalog/DIS-001')

    expect(
      screen.getByRole('link', { name: 'Grey blight' }),
    ).toHaveAttribute('href', '/cases/catalog/DIS-002')

    expect(screen.getByText('v2')).toBeInTheDocument()
    expect(screen.getByText('v3')).toBeInTheDocument()
  })

  it('searches case history records', () => {
    renderPage()

    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search case history' }),
      {
        target: { value: 'Blister blight' },
      },
    )

    expect(
      screen.getByRole('link', { name: 'CASE-011' }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('link', { name: 'CASE-014' }),
    ).not.toBeInTheDocument()
  })

  it('filters cases by status', () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Status: All statuses',
      }),
    )

    fireEvent.click(
      screen.getByRole('option', { name: 'Closed' }),
    )

    expect(
      screen.getByRole('link', { name: 'CASE-014' }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('link', { name: 'CASE-011' }),
    ).not.toBeInTheDocument()
  })

  it('filters cases by estate', () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Estate: All estates',
      }),
    )

    fireEvent.click(
      screen.getByRole('option', { name: 'EST-001' }),
    )

    expect(
      screen.getByRole('link', { name: 'CASE-011' }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('link', { name: 'CASE-014' }),
    ).not.toBeInTheDocument()
  })

  it('resets all filters', () => {
    renderPage()

    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search case history' }),
      {
        target: { value: 'CASE-011' },
      },
    )

    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Status: All statuses',
      }),
    )

    fireEvent.click(
      screen.getByRole('option', { name: 'Diagnosed' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset' }),
    )

    expect(
      screen.getByRole('searchbox', { name: 'Search case history' }),
    ).toHaveValue('')

    expect(
      screen.getByRole('combobox', {
        name: 'Status: All statuses',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('combobox', {
        name: 'Estate: All estates',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'CASE-011' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'CASE-014' }),
    ).toBeInTheDocument()
  })
})