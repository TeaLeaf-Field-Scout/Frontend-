import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DiseaseCatalogPage } from '../DiseaseCatalogPage'

const { mockUseCasesWorkspace, mockSaveDraft, mockPublishVersion } =
  vi.hoisted(() => ({
    mockUseCasesWorkspace: vi.fn(),
    mockSaveDraft: vi.fn(),
    mockPublishVersion: vi.fn(),
  }))

vi.mock('../../services/queries', () => ({
  useCasesWorkspace: mockUseCasesWorkspace,
  useCasesActions: () => ({
    saveCatalogDraft: {
      mutateAsync: mockSaveDraft,
      isPending: false,
    },
    publishCatalogVersion: {
      mutateAsync: mockPublishVersion,
      isPending: false,
    },
  }),
}))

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
      { id: 'SYM-001', name: 'Leaf spots' },
    ],
    referenceImages: [],
    updatedAt: '2026-12-01T10:00:00Z',
    updatedBy: 'EXPERT-001',
  },
  draftRevision: {
    revisionId: 'REV-003',
    versionNumber: 3,
    name: 'Blister blight revised',
    summary: 'Updated clinical summary.',
    symptoms: [
      { id: 'SYM-001', name: 'Leaf spots' },
      { id: 'SYM-002', name: 'Leaf lesions' },
    ],
    referenceImages: [],
    updatedAt: '2026-12-10T10:00:00Z',
    updatedBy: 'EXPERT-001',
  },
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
}

const greyBlight = {
  ...blisterBlight,
  id: 'DIS-002',
  code: 'DIS-002',
  name: 'Grey blight',
  status: 'inactive',
  activeRevision: {
    ...blisterBlight.activeRevision,
    revisionId: 'REV-002',
    name: 'Grey blight',
    summary: 'A disease causing grey lesions.',
  },
  draftRevision: undefined,
  symptoms: [
    {
      id: 'SYM-001',
      name: 'Leaf spots',
      description: 'Small spots on tea leaves.',
    },
  ],
}

const workspace = {
  cases: [],
  pendingReferrals: [],
  catalogVersions: [
    {
      id: 'CAT-001',
      versionNumber: 2,
      status: 'Published',
      publishedAt: '2026-12-01T10:00:00Z',
      releaseNotes: 'Initial catalog release.',
    },
    {
      id: 'CAT-002',
      versionNumber: 3,
      status: 'Draft',
      releaseNotes: 'Updated disease information.',
    },
  ],
  diseases: [blisterBlight, greyBlight],
  notifications: [],
  kpi: {
    totalCases: 0,
    pendingLinkCount: 0,
    awaitingDiagnosisCount: 0,
    diagnosedCount: 0,
    closedCount: 0,
  },
}

function renderPage() {
  return render(
    <MemoryRouter>
      <DiseaseCatalogPage />
    </MemoryRouter>,
  )
}

describe('DiseaseCatalogPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseCasesWorkspace.mockReturnValue({
      data: workspace,
      isPending: false,
      isLoading: false,
      isError: false,
      error: null,
    })

    mockSaveDraft.mockResolvedValue(blisterBlight)
    mockPublishVersion.mockResolvedValue(workspace)
  })

  it('displays the disease catalog and disease records', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Disease Catalog' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'Blister blight' }),
    ).toHaveAttribute('href', '/cases/catalog/DIS-001')

    expect(screen.getByText('DIS-001')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'New Draft' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Publish Version' }),
    ).toBeInTheDocument()
  })

  it('searches and filters catalog diseases', () => {
    renderPage()

    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search diseases' }),
      { target: { value: 'Grey blight' } },
    )

    expect(screen.getByText('Grey blight')).toBeInTheDocument()
    expect(screen.queryByText('Blister blight')).not.toBeInTheDocument()

    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search diseases' }),
      { target: { value: '' } },
    )

    fireEvent.click(
      screen.getByRole('combobox', { name: 'Status: All statuses' }),
    )

    fireEvent.click(
      screen.getByRole('option', { name: 'Inactive' }),
    )

    expect(screen.getByText('Grey blight')).toBeInTheDocument()
    expect(screen.queryByText('Blister blight')).not.toBeInTheDocument()
  })

  it('displays unique symptoms in the Symptoms tab', () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('tab', { name: 'Symptoms' }),
    )

    expect(screen.getByText('Leaf spots')).toBeInTheDocument()
    expect(screen.getByText('Leaf lesions')).toBeInTheDocument()

    expect(
      screen.getByText('Blister blight, Grey blight'),
    ).toBeInTheDocument()
  })

  it('displays catalog versions in the Versions tab', () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('tab', { name: 'Versions' }),
    )

    expect(screen.getByText('v2')).toBeInTheDocument()
    expect(screen.getByText('v3')).toBeInTheDocument()
    expect(
      screen.getByText('Initial catalog release.'),
    ).toBeInTheDocument()
  })

  it('edits and saves an existing disease draft', async () => {
    renderPage()

    const diseaseRow = screen.getByRole('link', {
      name: 'Blister blight',
    }).closest('tr')

    expect(diseaseRow).not.toBeNull()

    fireEvent.click(
      within(diseaseRow as HTMLElement).getByRole('button', {
        name: 'Edit',
      }),
    )

    // Use the existing input value to locate the disease name field.
    fireEvent.change(
      screen.getByDisplayValue('Blister blight revised'),
      {
        target: { value: 'Blister blight updated' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Save Draft' }),
    )

    await waitFor(() => {
      expect(mockSaveDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          diseaseId: 'DIS-001',
          name: 'Blister blight updated',
          summary: 'Updated clinical summary.',
          expectedVersion: 2,
          idempotencyKey: expect.any(String),
        }),
      )
    })
  })

  it('requires acknowledgement before publishing a catalog version', async () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('button', { name: 'Publish Version' }),
    )

    const dialog = screen.getByRole('dialog')

    const publishButton = within(dialog).getByRole('button', {
      name: 'Publish Version',
    })

    expect(publishButton).toBeDisabled()

    fireEvent.click(
      within(dialog).getByRole('checkbox', {
        name: /Existing diagnoses remain pinned/,
      }),
    )

    expect(publishButton).toBeEnabled()

    fireEvent.click(publishButton)

    await waitFor(() => {
      expect(mockPublishVersion).toHaveBeenCalledWith(
        expect.objectContaining({
          versionNumber: 3,
          idempotencyKey: expect.any(String),
        }),
      )
    })
  })
})