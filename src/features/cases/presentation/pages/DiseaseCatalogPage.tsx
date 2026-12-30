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
  SelectField,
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
  DiseaseReferenceImage,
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
  CatalogStatusBadge,
  CasesQueryBoundary,
} from '../components/badges'
import { DiseaseDraftFormFields } from '../components/DiseaseDraftFormFields'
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
  const [draftPathogen, setDraftPathogen] = useState('')
  const [draftCategory, setDraftCategory] = useState<DiseaseCategory>('Fungal')
  const [draftSummary, setDraftSummary] = useState('')
  const [draftCriteria, setDraftCriteria] = useState('')
  const [draftTreatment, setDraftTreatment] = useState('')
  const [selectedSymptomIds, setSelectedSymptomIds] = useState<string[]>([])
  const [customSymptoms, setCustomSymptoms] = useState<DiseaseSymptom[]>([])
  const [editedSymptoms, setEditedSymptoms] = useState<Record<string, DiseaseSymptom>>({})
  const [draftImages, setDraftImages] = useState<DiseaseReferenceImage[]>([])
  const [draftError, setDraftError] = useState('')

  const [symptomModalOpen, setSymptomModalOpen] = useState(false)
  const [editingSymptomId, setEditingSymptomId] = useState<string | null>(null)
  const [symptomNameInput, setSymptomNameInput] = useState('')
  const [symptomDescriptionInput, setSymptomDescriptionInput] = useState('')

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

  const allSymptoms = useMemo(() => {
    const unique = new Map<string, SymptomRow>()

    for (const disease of workspace.diseases) {
      for (const symptom of disease.symptoms) {
        const override = editedSymptoms[symptom.id]
        const resolved = override ?? symptom
        const existing = unique.get(symptom.id)

        if (existing) {
          if (!existing.diseaseNames.includes(disease.name)) {
            existing.diseaseNames.push(disease.name)
          }
        } else {
          unique.set(symptom.id, {
            ...resolved,
            diseaseNames: [disease.name],
          })
        }
      }
    }

    for (const symptom of customSymptoms) {
      const resolved = editedSymptoms[symptom.id] ?? symptom
      if (!unique.has(symptom.id)) {
        unique.set(symptom.id, {
          ...resolved,
          diseaseNames: [],
        })
      }
    }

    return [...unique.values()]
  }, [workspace.diseases, customSymptoms, editedSymptoms])

  const symptomRows = useMemo(() => {
    const query = search.trim().toLowerCase()

    return allSymptoms.filter((symptom) =>
      `${symptom.id} ${symptom.name} ${symptom.description ?? ''}`
        .toLowerCase()
        .includes(query),
    )
  }, [allSymptoms, search])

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
    const meta = resolveDiseaseMetadata(target)

    setDraftDiseaseId(target.id)
    setDraftName(revision.name)
    setDraftPathogen(meta.pathogen)
    setDraftCategory(meta.category)
    setDraftSummary(revision.summary)
    setDraftCriteria(meta.diagnosticCriteria)
    setDraftTreatment(meta.treatmentGuidance)
    setSelectedSymptomIds(revision.symptoms.map((symptom) => symptom.id))
    setDraftImages([...revision.referenceImages])
    setDraftError('')
    setDraftOpen(true)
  }

  function handleToggleSymptom(symptomId: string) {
    setSelectedSymptomIds((current) =>
      current.includes(symptomId)
        ? current.filter((id) => id !== symptomId)
        : [...current, symptomId],
    )
  }

  function handleAddSymptom(symptom: DiseaseSymptom) {
    setCustomSymptoms((current) => [...current, symptom])
    setSelectedSymptomIds((current) =>
      current.includes(symptom.id) ? current : [...current, symptom.id],
    )
  }

  function openSymptomModal(symptom?: SymptomRow) {
    if (symptom) {
      setEditingSymptomId(symptom.id)
      setSymptomNameInput(symptom.name)
      setSymptomDescriptionInput(symptom.description ?? '')
    } else {
      setEditingSymptomId(null)
      setSymptomNameInput('')
      setSymptomDescriptionInput('')
    }
    setSymptomModalOpen(true)
  }

  function handleSaveSymptom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = symptomNameInput.trim()
    if (!trimmedName) return

    if (editingSymptomId) {
      setEditedSymptoms((current) => ({
        ...current,
        [editingSymptomId]: {
          id: editingSymptomId,
          name: trimmedName,
          ...(symptomDescriptionInput.trim()
            ? { description: symptomDescriptionInput.trim() }
            : {}),
        },
      }))
    } else {
      const nextIndex = allSymptoms.length + 1
      const generatedId = `SYM-${String(nextIndex).padStart(3, '0')}`
      const uniqueId = allSymptoms.some((item) => item.id === generatedId)
        ? `SYM-${Date.now().toString().slice(-4)}`
        : generatedId

      setCustomSymptoms((current) => [
        ...current,
        {
          id: uniqueId,
          name: trimmedName,
          ...(symptomDescriptionInput.trim()
            ? { description: symptomDescriptionInput.trim() }
            : {}),
        },
      ])
    }

    setSymptomModalOpen(false)
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!draftDisease) {
      setDraftError('Select an existing catalog disease.')
      return
    }

    const symptoms = allSymptoms
      .filter((symptom) => selectedSymptomIds.includes(symptom.id))
      .map(({ id, name, description }) => ({
        id,
        name,
        ...(description ? { description } : {}),
      }))

    try {
      await actions.saveCatalogDraft.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: draftDisease.activeRevision.versionNumber,
        diseaseId: draftDisease.id,
        name: draftName.trim(),
        summary: draftSummary.trim(),
        symptoms,
        referenceImages: draftImages,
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
            <div className={sharedStyles.filterBar}>
              <SearchInput
                label="Search symptoms"
                placeholder="Search symptoms..."
                width={SEARCH_WIDTH}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button
                variant="secondary"
                icon="plus"
                onClick={() => openSymptomModal()}
              >
                Add Symptom
              </Button>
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
                  cell: (row) =>
                    row.diseaseNames.length > 0
                      ? row.diseaseNames.join(', ')
                      : 'Unassigned',
                },
                {
                  id: 'actions',
                  header: 'Action',
                  align: 'end',
                  cell: (row) => (
                    <Button
                      variant="ghost"
                      icon="edit"
                      onClick={() => openSymptomModal(row)}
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

          <SelectField
            label="Catalog disease"
            value={draftDiseaseId}
            onChange={(event) => {
              const selected = workspace.diseases.find(
                (item) => item.id === event.target.value,
              )

              if (selected) openDraft(selected)
            }}
            options={workspace.diseases.map((disease) => ({
              value: disease.id,
              label: `${disease.name} (${disease.code})`,
              disabled: disease.status === 'inactive',
            }))}
          />

          <DiseaseDraftFormFields
            name={draftName}
            onNameChange={setDraftName}
            pathogen={draftPathogen}
            onPathogenChange={setDraftPathogen}
            category={draftCategory}
            onCategoryChange={setDraftCategory}
            summary={draftSummary}
            onSummaryChange={setDraftSummary}
            diagnosticCriteria={draftCriteria}
            onDiagnosticCriteriaChange={setDraftCriteria}
            treatment={draftTreatment}
            onTreatmentChange={setDraftTreatment}
            availableSymptoms={allSymptoms}
            selectedSymptomIds={selectedSymptomIds}
            onToggleSymptom={handleToggleSymptom}
            onAddSymptom={handleAddSymptom}
            referenceImages={draftImages}
            onReferenceImagesChange={setDraftImages}
            canUploadReferenceImage
          />
        </form>
      </Modal>

      <Modal
        open={symptomModalOpen}
        title={editingSymptomId ? `Edit Symptom · ${editingSymptomId}` : 'Add New Symptom'}
        description="Maintain standardized clinical symptoms for the Disease Catalog."
        onClose={() => setSymptomModalOpen(false)}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setSymptomModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="symptom-editor-form">
              {editingSymptomId ? 'Save Changes' : 'Add Symptom'}
            </Button>
          </>
        }
      >
        <form
          id="symptom-editor-form"
          className={styles.form}
          onSubmit={handleSaveSymptom}
        >
          <TextField
            label="Symptom name"
            value={symptomNameInput}
            onChange={(event) => setSymptomNameInput(event.target.value)}
            required
          />
          <TextAreaField
            label="Description"
            value={symptomDescriptionInput}
            onChange={(event) => setSymptomDescriptionInput(event.target.value)}
            rows={3}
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