import { useMemo, useState, type FormEvent } from 'react'

import {
  Badge,
  Button,
  Card,
  DataTable,
  FilterSelect,
  Modal,
  PageHeader,
  SearchInput,
  Tabs,
  TextAreaField,
  TextField,
  usePageBreadcrumbs,
} from '@/shared/components'
import { useTableSort } from '@/shared/hooks'

import { newIdempotencyKey } from '@/shared/api'

import type {
  CatalogDiseaseDetail,
  CatalogVersionSummary,
  DiseaseSymptom,
  CasesWorkspace,
} from '../../domain/models'

import { canPublishCatalogDraft } from '../../domain/rules'

import {
  casesErrorText,
  casesPaths,
  formatCaseDateTime,
} from '../components/format'
import {
  parseReferenceImages,
  parseSymptoms,
  serializeReferenceImages,
  serializeSymptoms,
} from '../components/catalogFormat'

import {
  CatalogStatusBadge,
  CasesQueryBoundary,
} from '../components/badges'
import {
  resolveDiseaseMetadata,
  type DiseaseCategory,
} from '../components/diseaseMetadata'
import { CaseIdLink } from '../components/parts'

import {
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/DiseaseCatalogPage.module.css'

type CatalogTab = 'diseases' | 'symptoms' | 'versions'
type DiseaseFilter = 'all' | 'active' | 'draft' | 'inactive'
type CategoryFilter = 'all' | DiseaseCategory

interface SymptomRow extends DiseaseSymptom {
  diseaseNames: string[]
}

const DEFAULT_FILTER = 'all' as const
const INITIAL_TAB: CatalogTab = 'diseases'
const SEARCH_WIDTH = 420
const DRAFT_VERSION_STATUS = 'Draft' as const
const ALGAL_CATEGORY: DiseaseCategory = 'Algal'

const CATALOG_TABS = [
  { id: 'diseases', label: 'Diseases' },
  { id: 'symptoms', label: 'Symptoms' },
  { id: 'versions', label: 'Versions' },
] as const

const DISEASE_FILTERS = [
  { value: DEFAULT_FILTER, label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'inactive', label: 'Inactive' },
] as const

const CATEGORY_FILTERS = [
  { value: DEFAULT_FILTER, label: 'All categories' },
  { value: 'Fungal', label: 'Fungal' },
  { value: 'Algal', label: 'Algal' },
  { value: 'Bacterial', label: 'Bacterial' },
  { value: 'Nutrient', label: 'Nutrient' },
] as const

/**
 * CASE-07: Disease Catalog.
 * Provides disease search, symptom and version views, and catalog draft publishing.
 */
export function DiseaseCatalogPage() {
  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Disease Catalog' },
  ])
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

  const [activeTab, setActiveTab] = useState<CatalogTab>(INITIAL_TAB)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<DiseaseFilter>(DEFAULT_FILTER)
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(DEFAULT_FILTER)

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
    (version) => version.status === DRAFT_VERSION_STATUS,
  )

  const canPublish = canPublishCatalogDraft(
    workspace.catalogVersions,
    workspace.diseases,
  )

  const filteredDiseases = useMemo(() => {
    const query = search.trim().toLowerCase()

    return workspace.diseases.filter((disease) => {
      const meta = resolveDiseaseMetadata(disease)

      const matchesSearch =
        !query ||
        disease.name.toLowerCase().includes(query) ||
        disease.code.toLowerCase().includes(query) ||
        disease.id.toLowerCase().includes(query) ||
        meta.pathogen.toLowerCase().includes(query)

      const matchesStatus =
        statusFilter === DEFAULT_FILTER || disease.status === statusFilter

      const matchesCategory =
        categoryFilter === DEFAULT_FILTER || meta.category === categoryFilter

      return matchesSearch && matchesStatus && matchesCategory
    })
  }, [workspace.diseases, search, statusFilter, categoryFilter])

  const diseaseTable = useTableSort(filteredDiseases, {
    disease: (row) => row.name,
    pathogen: (row) => resolveDiseaseMetadata(row).pathogen,
    category: (row) => resolveDiseaseMetadata(row).category,
    symptoms: (row) => String(row.symptoms.length).padStart(2, '0'),
    version: (row) =>
      String(row.draftRevision?.versionNumber ?? row.activeRevision.versionNumber).padStart(2, '0'),
    status: (row) => row.status,
  })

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
    setDraftSymptoms(serializeSymptoms(revision.symptoms))
    setDraftImages(serializeReferenceImages(revision.referenceImages))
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
      setDraftError(casesErrorText(error))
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
      setPublishError(casesErrorText(error))
    }
  }

  return (
    <main className={styles.page}>
      <PageHeader
        title="Disease Catalog"
        subtitle="Manage disease information, clinical symptoms and catalog versions."
        actions={
          <div className={styles.headerActions}>
            <Button variant="secondary" icon="plus" onClick={() => openDraft()}>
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
          <Card>
            <div className={sharedStyles.filterBar}>
              <SearchInput
                label="Search diseases"
                placeholder="Search by disease name or code..."
                width={SEARCH_WIDTH}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <FilterSelect<CategoryFilter>
                label="Category"
                value={categoryFilter}
                options={CATEGORY_FILTERS}
                onChange={setCategoryFilter}
              />

              <FilterSelect
                label="Status"
                value={statusFilter}
                options={DISEASE_FILTERS}
                onChange={setStatusFilter}
              />

              <Button
                variant="ghost"
                icon="refresh"
                className={sharedStyles.resetButton}
                disabled={
                  search === '' &&
                  statusFilter === DEFAULT_FILTER &&
                  categoryFilter === DEFAULT_FILTER
                }
                onClick={() => {
                  setSearch('')
                  setStatusFilter(DEFAULT_FILTER)
                  setCategoryFilter(DEFAULT_FILTER)
                }}
              >
                Reset filters
              </Button>
            </div>

            <DataTable
              caption="Disease catalog"
              rows={diseaseTable.rows}
              rowKey={(row) => row.id}
              sort={diseaseTable.sort}
              onSort={diseaseTable.onSort}
              empty="No diseases match the selected filters."
              columns={[
                {
                  id: 'disease',
                  header: 'Disease',
                  sortable: true,
                  cell: (row) => (
                    <span>
                      <CaseIdLink to={casesPaths.disease(row.id)}>
                        {row.name}
                      </CaseIdLink>
                      <span className={sharedStyles.attentionDetail}>{row.code}</span>
                    </span>
                  ),
                },
                {
                  id: 'pathogen',
                  header: 'Pathogen',
                  sortable: true,
                  cell: (row) => <em>{resolveDiseaseMetadata(row).pathogen}</em>,
                },
                {
                  id: 'category',
                  header: 'Category',
                  sortable: true,
                  cell: (row) => {
                    const category = resolveDiseaseMetadata(row).category
                    return (
                      <Badge tone={category === ALGAL_CATEGORY ? 'teal' : 'neutral'}>
                        {category}
                      </Badge>
                    )
                  },
                },
                {
                  id: 'symptoms',
                  header: 'Symptoms',
                  sortable: true,
                  cell: (row) => row.symptoms.length,
                },
                {
                  id: 'version',
                  header: 'Version',
                  sortable: true,
                  cell: (row) =>
                    `v${row.draftRevision?.versionNumber ?? row.activeRevision.versionNumber}`,
                },
                {
                  id: 'status',
                  header: 'Status',
                  sortable: true,
                  cell: (row) => <CatalogStatusBadge status={row.status} />,
                },
                {
                  id: 'actions',
                  header: 'Action',
                  align: 'end',
                  cell: (row) => (
                    <Button
                      variant="ghost"
                      icon="edit"
                      onClick={() => openDraft(row)}
                    >
                      Edit
                    </Button>
                  ),
                },
              ]}
            />
          </Card>
        </section>
      )}

      {activeTab === 'symptoms' && (
        <section
          className={styles.panel}
          role="tabpanel"
          id="disease-catalog-panel-symptoms"
          aria-labelledby="disease-catalog-tab-symptoms"
        >
          <Card>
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
          </Card>
        </section>
      )}

      {activeTab === 'versions' && (
        <section
          className={styles.panel}
          role="tabpanel"
          id="disease-catalog-panel-versions"
          aria-labelledby="disease-catalog-tab-versions"
        >
          <Card>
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
          </Card>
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