import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import {
  Badge,
  Button,
  DataTable,
  FilterSelect,
  Modal,
  PageHeader,
  SearchInput,
  Tabs,
  TextAreaField,
  TextField,
} from '@/shared/components'

import { newIdempotencyKey } from '@/shared/api'

import type {
  CatalogDiseaseDetail,
  CatalogVersionSummary,
  DiseaseReferenceImage,
  DiseaseSymptom,
  CasesWorkspace,
} from '../../domain/models'

import { canPublishCatalogDraft } from '../../domain/rules'

import {
  casesPaths,
  formatCaseDateTime,
} from '../components/format'

import {
  CatalogStatusBadge,
  CasesQueryBoundary,
} from '../components/badges'

import {
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import styles from './styles/DiseaseCatalogPage.module.css'

type CatalogTab = 'diseases' | 'symptoms' | 'versions'
type DiseaseFilter = 'all' | 'active' | 'draft' | 'inactive'

interface SymptomRow extends DiseaseSymptom {
  diseaseNames: string[]
}

const CATALOG_TABS = [
  { id: 'diseases', label: 'Diseases' },
  { id: 'symptoms', label: 'Symptoms' },
  { id: 'versions', label: 'Versions' },
] as const

const DISEASE_FILTERS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'inactive', label: 'Inactive' },
] as const

function symptomText(symptoms: readonly DiseaseSymptom[]) {
  return symptoms
    .map((symptom) =>
      `${symptom.id} | ${symptom.name} | ${symptom.description ?? ''}`,
    )
    .join('\n')
}

function referenceImageText(images: readonly DiseaseReferenceImage[]) {
  return images
    .map((image) => `${image.url} | ${image.caption ?? ''}`)
    .join('\n')
}

function parseSymptoms(value: string): DiseaseSymptom[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, name, description] = line.split('|').map((part) => part.trim())

      return {
        id,
        name,
        ...(description ? { description } : {}),
      }
    })
}

function parseReferenceImages(
  value: string,
  diseaseId: string,
): DiseaseReferenceImage[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [url, caption] = line.split('|').map((part) => part.trim())

      return {
        id: `${diseaseId}-REF-${index + 1}`,
        url,
        ...(caption ? { caption } : {}),
      }
    })
}

/**
 * CASE-07: Disease Catalog.
 * Provides disease search, symptom and version views, and catalog draft publishing.
 */
export function DiseaseCatalogPage() {
  const workspaceQuery = useCasesWorkspace()

  return (
    <CasesQueryBoundary query={workspaceQuery} label="disease catalog">
      {(workspace) => <DiseaseCatalogContent workspace={workspace} />}
    </CasesQueryBoundary>
  )
}

function DiseaseCatalogContent({
  workspace,
}: {
  workspace: CasesWorkspace
}) {
  const actions = useCasesActions()

  const [activeTab, setActiveTab] = useState<CatalogTab>('diseases')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<DiseaseFilter>('all')

  const [draftOpen, setDraftOpen] = useState(false)
  const [draftDiseaseId, setDraftDiseaseId] = useState('')
  const [draftName, setDraftName] = useState('')
  const [draftSummary, setDraftSummary] = useState('')
  const [draftSymptoms, setDraftSymptoms] = useState('')
  const [draftImages, setDraftImages] = useState('')
  const [draftError, setDraftError] = useState('')

  const [publishOpen, setPublishOpen] = useState(false)
  const [releaseNotes, setReleaseNotes] = useState('')
  const [publishAcknowledged, setPublishAcknowledged] = useState(false)
  const [publishError, setPublishError] = useState('')

  const draftDisease = workspace.diseases.find(
    (disease) => disease.id === draftDiseaseId,
  )

  const draftVersion = workspace.catalogVersions.find(
    (version) => version.status === 'Draft',
  )

  const canPublish = canPublishCatalogDraft(
    workspace.catalogVersions,
    workspace.diseases,
  )

  const filteredDiseases = useMemo(() => {
    const query = search.trim().toLowerCase()

    return workspace.diseases.filter((disease) => {
      const matchesSearch =
        !query ||
        disease.name.toLowerCase().includes(query) ||
        disease.code.toLowerCase().includes(query) ||
        disease.id.toLowerCase().includes(query)

      const matchesStatus =
        statusFilter === 'all' || disease.status === statusFilter

      return matchesSearch && matchesStatus
    })
  }, [workspace.diseases, search, statusFilter])

  const symptomRows = useMemo(() => {
    const unique = new Map<string, SymptomRow>()

    for (const disease of workspace.diseases) {
      for (const symptom of disease.symptoms) {
        const existing = unique.get(symptom.id)

        if (existing) {
          if (!existing.diseaseNames.includes(disease.name)) {
            existing.diseaseNames.push(disease.name)
          }
        } else {
          unique.set(symptom.id, {
            ...symptom,
            diseaseNames: [disease.name],
          })
        }
      }
    }

    const query = search.trim().toLowerCase()

    return [...unique.values()].filter((symptom) =>
      `${symptom.id} ${symptom.name} ${symptom.description ?? ''}`
        .toLowerCase()
        .includes(query),
    )
  }, [workspace.diseases, search])

  function openDraft(disease?: CatalogDiseaseDetail) {
    const target = disease ?? workspace.diseases.find(
      (item) => item.status !== 'inactive',
    )

    if (!target) {
      setDraftError('There are no existing diseases available for drafting.')
      setDraftOpen(true)
      return
    }

    const revision = target.draftRevision ?? target.activeRevision

    setDraftDiseaseId(target.id)
    setDraftName(revision.name)
    setDraftSummary(revision.summary)
    setDraftSymptoms(symptomText(revision.symptoms))
    setDraftImages(referenceImageText(revision.referenceImages))
    setDraftError('')
    setDraftOpen(true)
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!draftDisease) {
      setDraftError('Select an existing catalog disease.')
      return
    }

    const symptoms = parseSymptoms(draftSymptoms)

    if (symptoms.some((symptom) => !symptom.id || !symptom.name)) {
      setDraftError(
        'Enter each symptom as ID | Name | Description.',
      )
      return
    }

    try {
      await actions.saveCatalogDraft.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: draftDisease.activeRevision.versionNumber,
        diseaseId: draftDisease.id,
        name: draftName.trim(),
        summary: draftSummary.trim(),
        symptoms,
        referenceImages: parseReferenceImages(
          draftImages,
          draftDisease.id,
        ),
      })

      setDraftOpen(false)
    } catch (error) {
      setDraftError(
        error instanceof Error ? error.message : 'Unable to save catalog draft.',
      )
    }
  }

  async function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!draftVersion || !publishAcknowledged) return

    try {
      await actions.publishCatalogVersion.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        versionNumber: draftVersion.versionNumber,
        releaseNotes: releaseNotes.trim() || undefined,
      })

      setPublishOpen(false)
      setReleaseNotes('')
      setPublishAcknowledged(false)
    } catch (error) {
      setPublishError(
        error instanceof Error ? error.message : 'Unable to publish catalog version.',
      )
    }
  }

  return (
    <main className={styles.page}>
      <PageHeader
        title="Disease Catalog"
        subtitle="Manage disease information, clinical symptoms and catalog versions."
        actions={
          <div className={styles.headerActions}>
            <Button variant="secondary" onClick={() => openDraft()}>
              New Draft
            </Button>

            {canPublish && (
              <Button onClick={() => {
                setPublishError('')
                setPublishOpen(true)
              }}>
                Publish Version
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        items={CATALOG_TABS}
        value={activeTab}
        onChange={(value) => {
          setActiveTab(value)
          setSearch('')
        }}
        label="Disease catalog sections"
        idBase="disease-catalog"
      />

      {activeTab === 'diseases' && (
        <section
          className={styles.panel}
          role="tabpanel"
          id="disease-catalog-panel-diseases"
          aria-labelledby="disease-catalog-tab-diseases"
        >
          <div className={styles.toolbar}>
            <SearchInput
              label="Search diseases"
              placeholder="Search by disease name or code..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <FilterSelect
              label="Status"
              value={statusFilter}
              options={DISEASE_FILTERS}
              onChange={setStatusFilter}
            />
          </div>

          <DataTable
            caption="Disease catalog"
            rows={filteredDiseases}
            rowKey={(row) => row.id}
            empty="No diseases match the selected filters."
            columns={[
              {
                id: 'disease',
                header: 'Disease',
                cell: (row) => (
                  <Link to={casesPaths.disease(row.id)}>
                    {row.name}
                  </Link>
                ),
              },
              {
                id: 'code',
                header: 'Code',
                cell: (row) => row.code,
              },
              {
                id: 'version',
                header: 'Version',
                cell: (row) =>
                  `v${row.draftRevision?.versionNumber ?? row.activeRevision.versionNumber}`,
              },
              {
                id: 'status',
                header: 'Status',
                cell: (row) => <CatalogStatusBadge status={row.status} />,
              },
              {
                id: 'actions',
                header: 'Actions',
                cell: (row) => (
                  <Button
                    variant="secondary"
                    onClick={() => openDraft(row)}
                  >
                    Edit
                  </Button>
                ),
              },
            ]}
          />
        </section>
      )}

      {activeTab === 'symptoms' && (
        <section
          className={styles.panel}
          role="tabpanel"
          id="disease-catalog-panel-symptoms"
          aria-labelledby="disease-catalog-tab-symptoms"
        >
          <div className={styles.toolbar}>
            <SearchInput
              label="Search symptoms"
              placeholder="Search symptoms..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <DataTable
            caption="Catalog symptoms"
            rows={symptomRows}
            rowKey={(row) => row.id}
            empty="No symptoms match your search."
            columns={[
              {
                id: 'id',
                header: 'Symptom ID',
                cell: (row) => row.id,
              },
              {
                id: 'name',
                header: 'Symptom',
                cell: (row) => row.name,
              },
              {
                id: 'description',
                header: 'Description',
                cell: (row) => row.description ?? 'Not specified',
              },
              {
                id: 'diseases',
                header: 'Associated diseases',
                cell: (row) => row.diseaseNames.join(', '),
              },
            ]}
          />
        </section>
      )}

      {activeTab === 'versions' && (
        <section
          className={styles.panel}
          role="tabpanel"
          id="disease-catalog-panel-versions"
          aria-labelledby="disease-catalog-tab-versions"
        >
          <DataTable<CatalogVersionSummary>
            caption="Catalog versions"
            rows={workspace.catalogVersions}
            rowKey={(row) => row.id}
            empty="No catalog versions are available."
            columns={[
              {
                id: 'version',
                header: 'Version',
                cell: (row) => `v${row.versionNumber}`,
              },
              {
                id: 'status',
                header: 'Status',
                cell: (row) => (
                  <Badge
                    tone={
                      row.status === 'Draft'
                        ? 'warning'
                        : row.status === 'Published'
                          ? 'success'
                          : 'info'
                    }
                  >
                    {row.status}
                  </Badge>
                ),
              },
              {
                id: 'published',
                header: 'Published',
                cell: (row) =>
                  row.publishedAt
                    ? formatCaseDateTime(row.publishedAt)
                    : 'Not published',
              },
              {
                id: 'notes',
                header: 'Release notes',
                cell: (row) => row.releaseNotes ?? 'No notes',
              },
            ]}
          />
        </section>
      )}

      <Modal
        open={draftOpen}
        title="Disease draft"
        description="Create or update a draft revision for an existing catalog disease."
        onClose={() => setDraftOpen(false)}
        size="large"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDraftOpen(false)}
              disabled={actions.saveCatalogDraft.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="disease-draft-form"
              loading={actions.saveCatalogDraft.isPending}
            >
              Save Draft
            </Button>
          </>
        }
      >
        <form
          id="disease-draft-form"
          className={styles.form}
          onSubmit={(event) => void handleSaveDraft(event)}
        >
          {draftError && (
            <p className={styles.error} role="alert">
              {draftError}
            </p>
          )}

          <label className={styles.field}>
            Catalog disease
            <select
              value={draftDiseaseId}
              onChange={(event) => {
                const selected = workspace.diseases.find(
                  (item) => item.id === event.target.value,
                )

                if (selected) openDraft(selected)
              }}
            >
              {workspace.diseases.map((disease) => (
                <option
                  key={disease.id}
                  value={disease.id}
                  disabled={disease.status === 'inactive'}
                >
                  {disease.name} ({disease.code})
                </option>
              ))}
            </select>
          </label>

          <TextField
            label="Disease name"
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            required
          />

          <TextAreaField
            label="Clinical summary"
            value={draftSummary}
            onChange={(event) => setDraftSummary(event.target.value)}
            required
            rows={3}
          />

          <TextAreaField
            label="Symptoms"
            value={draftSymptoms}
            onChange={(event) => setDraftSymptoms(event.target.value)}
            rows={5}
            hint="One symptom per line: ID | Name | Description"
          />

          <TextAreaField
            label="Reference images"
            value={draftImages}
            onChange={(event) => setDraftImages(event.target.value)}
            rows={3}
            hint="One image URL per line: URL | Caption"
          />
        </form>
      </Modal>

      <Modal
        open={publishOpen}
        title="Publish catalog version"
        description={
          draftVersion
            ? `Publish catalog version v${draftVersion.versionNumber}?`
            : 'No draft version is available.'
        }
        onClose={() => setPublishOpen(false)}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPublishOpen(false)}
              disabled={actions.publishCatalogVersion.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="publish-catalog-form"
              disabled={!publishAcknowledged || !draftVersion}
              loading={actions.publishCatalogVersion.isPending}
            >
              Publish Version
            </Button>
          </>
        }
      >
        <form
          id="publish-catalog-form"
          className={styles.form}
          onSubmit={(event) => void handlePublish(event)}
        >
          {publishError && (
            <p className={styles.error} role="alert">
              {publishError}
            </p>
          )}

          <TextAreaField
            label="Release notes"
            value={releaseNotes}
            onChange={(event) => setReleaseNotes(event.target.value)}
            rows={3}
          />

          <label className={styles.acknowledgement}>
            <input
              type="checkbox"
              checked={publishAcknowledged}
              onChange={(event) =>
                setPublishAcknowledged(event.target.checked)
              }
            />
            <span>
              Existing diagnoses remain pinned to their original catalog version.
            </span>
          </label>
        </form>
      </Modal>
    </main>
  )
}