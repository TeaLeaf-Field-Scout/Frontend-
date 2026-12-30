import { useMemo, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { EvidenceImage } from '@/features/capture'

import {
  Badge,
  Button,
  Card,
  DataTable,
  Modal,
  PageHeader,
  TextAreaField,
  usePageBreadcrumbs,
} from '@/shared/components'

import { newIdempotencyKey } from '@/shared/api'
import type { DiseaseId } from '@/shared/types'

import type {
  CatalogDiseaseDetail,
  CasesWorkspace,
  DiseaseReferenceImage,
  DiseaseSymptom,
} from '../../domain/models'

import {
  casesPaths,
  casesErrorText,
  formatCaseDateTime,
} from '../components/format'

import {
  CatalogStatusBadge,
  CasesQueryBoundary,
  CaseStatusBadge,
} from '../components/badges'
import { DiseaseDraftFormFields } from '../components/DiseaseDraftFormFields'
import {
  resolveDiseaseMetadata,
  type DiseaseCategory,
} from '../components/diseaseMetadata'
import { CaseFields, CaseIdLink } from '../components/parts'

import {
  useCatalogDisease,
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/DiseaseDetailPage.module.css'

const ACTIVE_DISEASE_STATUS = 'active' as const
const NOT_SPECIFIED_LABEL = 'Not specified'
const NOT_RECORDED_LABEL = 'Not recorded'

/**
 * CASE-08: Disease Detail.
 * Displays the reference image, clinical profile, diagnostic criteria, treatment guidance,
 * symptoms, linked cases, and expert draft/deactivation actions.
 */
export function DiseaseDetailPage() {
  const { diseaseId = '' } = useParams()

  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Disease Catalog', to: casesPaths.catalog },
    { label: diseaseId || 'Disease Detail' },
  ])

  const diseaseQuery = useCatalogDisease(diseaseId as DiseaseId)
  const workspaceQuery = useCasesWorkspace()

  if (!diseaseId) {
    return <p role="alert">A disease ID is required.</p>
  }

  return (
    <CasesQueryBoundary query={diseaseQuery} label="disease details">
      {(disease) => (
        <CasesQueryBoundary query={workspaceQuery} label="Cases workspace">
          {(workspace) => (
            <DiseaseDetailContent disease={disease} workspace={workspace} />
          )}
        </CasesQueryBoundary>
      )}
    </CasesQueryBoundary>
  )
}

/** Renders clinical profile, reference plate, symptoms, linked cases, and edit/deactivate modals. */
function DiseaseDetailContent({
  disease,
  workspace,
}: {
  disease: CatalogDiseaseDetail
  workspace: CasesWorkspace
}) {
  const actions = useCasesActions()
  const metadata = resolveDiseaseMetadata(disease)

  const [editOpen, setEditOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftPathogen, setDraftPathogen] = useState('')
  const [draftCategory, setDraftCategory] = useState<DiseaseCategory>('Fungal')
  const [draftSummary, setDraftSummary] = useState('')
  const [draftCriteria, setDraftCriteria] = useState('')
  const [draftTreatment, setDraftTreatment] = useState('')
  const [selectedSymptomIds, setSelectedSymptomIds] = useState<string[]>([])
  const [customSymptoms, setCustomSymptoms] = useState<DiseaseSymptom[]>([])
  const [draftImages, setDraftImages] = useState<DiseaseReferenceImage[]>([])
  const [draftError, setDraftError] = useState('')

  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deactivateReason, setDeactivateReason] = useState('')
  const [deactivateError, setDeactivateError] = useState('')

  const linkedCases = workspace.cases.filter(
    (caseRecord) => caseRecord.diagnosis?.diseaseId === disease.id,
  )

  const catalogSymptoms = useMemo(() => {
    const map = new Map<string, DiseaseSymptom>()
    for (const item of workspace.diseases) {
      for (const symptom of item.activeRevision.symptoms) {
        if (!map.has(symptom.id)) map.set(symptom.id, symptom)
      }
    }
    for (const symptom of disease.activeRevision.symptoms) {
      if (!map.has(symptom.id)) map.set(symptom.id, symptom)
    }
    for (const symptom of customSymptoms) {
      map.set(symptom.id, symptom)
    }
    return [...map.values()]
  }, [workspace.diseases, disease.activeRevision.symptoms, customSymptoms])

  const primaryImage =
    disease.draftRevision?.referenceImages[0] ??
    disease.activeRevision.referenceImages[0] ??
    disease.referenceImages[0]

  function openEditDraft() {
    const revision = disease.draftRevision ?? disease.activeRevision

    setDraftName(revision.name)
    setDraftPathogen(metadata.pathogen)
    setDraftCategory(metadata.category)
    setDraftSummary(revision.summary)
    setDraftCriteria(metadata.diagnosticCriteria)
    setDraftTreatment(metadata.treatmentGuidance)
    setSelectedSymptomIds(revision.symptoms.map((symptom) => symptom.id))
    setDraftImages([...revision.referenceImages])
    setDraftError('')
    setEditOpen(true)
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

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const chosenSymptoms = catalogSymptoms.filter((symptom) =>
      selectedSymptomIds.includes(symptom.id),
    )

    try {
      await actions.saveCatalogDraft.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: disease.activeRevision.versionNumber,
        diseaseId: disease.id,
        name: draftName.trim(),
        summary: draftSummary.trim(),
        symptoms: chosenSymptoms,
        referenceImages: draftImages,
      })

      setEditOpen(false)
    } catch (error) {
      setDraftError(casesErrorText(error))
    }
  }

  async function handleDeactivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!deactivateReason.trim()) {
      setDeactivateError('A reason is required.')
      return
    }

    try {
      await actions.deactivateDisease.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: disease.activeRevision.versionNumber,
        diseaseId: disease.id,
        reason: deactivateReason.trim(),
      })

      setDeactivateOpen(false)
      setDeactivateReason('')
    } catch (error) {
      setDeactivateError(casesErrorText(error))
    }
  }

  return (
    <main className={sharedStyles.page}>
      <PageHeader
        title={disease.name}
        subtitle={`Disease Catalog · ${disease.code} · ${metadata.pathogen}`}
        back={{
          to: casesPaths.catalog,
          label: 'Disease Catalog',
        }}
        actions={(
          <div className={sharedStyles.actionsInline}>
            <CatalogStatusBadge status={disease.status} />

            <Button variant="secondary" icon="edit" onClick={openEditDraft}>
              Edit Draft
            </Button>

            {disease.status === ACTIVE_DISEASE_STATUS && (
              <Button
                variant="destructive"
                icon="archive"
                onClick={() => {
                  setDeactivateError('')
                  setDeactivateOpen(true)
                }}
              >
                Deactivate
              </Button>
            )}
          </div>
        )}
      />

      <div className={sharedStyles.splitWideLeft}>
        <div className={sharedStyles.stack}>
          <Card title="Clinical Profile">
            <div className={sharedStyles.stack}>
              <div
                className={
                  disease.status === ACTIVE_DISEASE_STATUS
                    ? `${sharedStyles.diseaseBox} ${sharedStyles.diseaseBoxConfirmed}`
                    : sharedStyles.diseaseBox
                }
              >
                <span className={sharedStyles.sectionEyebrow}>
                  {disease.code} · Revision {disease.activeRevision.revisionId}
                </span>
                <p className={sharedStyles.diseaseTitle}>{disease.name}</p>
                <div className={sharedStyles.chips}>
                  <Badge tone={metadata.category === 'Algal' ? 'teal' : 'neutral'}>
                    {metadata.category}
                  </Badge>
                  <Badge tone="neutral">{metadata.pathogen}</Badge>
                  <Badge tone="neutral">v{disease.activeRevision.versionNumber}</Badge>
                  {disease.draftRevision && (
                    <Badge tone="warning">Draft revision available</Badge>
                  )}
                </div>
                <p className={sharedStyles.note}>{disease.activeRevision.summary}</p>
              </div>

              <div className={sharedStyles.referenceImageFrame}>
                <span className={sharedStyles.sectionEyebrow}>Reference Image</span>
                {primaryImage ? (
                  <img
                    src={primaryImage.url}
                    alt={primaryImage.caption ?? `${disease.name} reference`}
                    className={sharedStyles.referenceImage}
                  />
                ) : (
                  <EvidenceImage
                    evidence={{
                      imageId: `${disease.code}-REF`,
                      altText: `Botanical reference plate for ${disease.name}`,
                    }}
                  />
                )}
                <p className={sharedStyles.caption}>
                  {primaryImage?.caption ?? metadata.referenceCaption}
                </p>
              </div>

              <CaseFields
                items={[
                  { label: 'Disease ID', value: disease.id },
                  { label: 'Code', value: disease.code },
                  { label: 'Version', value: disease.activeRevision.versionNumber },
                  { label: 'Revision', value: disease.activeRevision.revisionId },
                  {
                    label: 'Updated',
                    value: formatCaseDateTime(disease.activeRevision.updatedAt),
                  },
                ]}
              />

              <div>
                <h3 className={sharedStyles.subheading}>Diagnostic criteria</h3>
                <p className={sharedStyles.note}>{metadata.diagnosticCriteria}</p>
              </div>

              <div>
                <h3 className={sharedStyles.subheading}>Treatment & management</h3>
                <p className={sharedStyles.note}>{metadata.treatmentGuidance}</p>
              </div>
            </div>
          </Card>

          <Card title="Symptoms">
            <DataTable<DiseaseSymptom>
              caption="Disease symptoms"
              rows={disease.activeRevision.symptoms}
              rowKey={(row) => row.id}
              empty={(
                <p className={sharedStyles.emptyTableMessage}>
                  No symptoms are recorded for this disease.
                </p>
              )}
              columns={[
                { id: 'id', header: 'Symptom ID', cell: (row) => row.id },
                { id: 'name', header: 'Symptom', cell: (row) => row.name },
                {
                  id: 'description',
                  header: 'Description',
                  cell: (row) => row.description ?? NOT_SPECIFIED_LABEL,
                },
              ]}
            />
          </Card>
        </div>

        <Card title="Linked Cases">
          <DataTable
            caption="Cases linked to this disease"
            rows={linkedCases}
            rowKey={(row) => row.id}
            empty={(
              <p className={sharedStyles.emptyTableMessage}>
                No diagnosed Cases are linked to this disease.
              </p>
            )}
            columns={[
              {
                id: 'case',
                header: 'Case ID',
                cell: (row) => (
                  <CaseIdLink to={casesPaths.case(row.id)}>{row.id}</CaseIdLink>
                ),
              },
              { id: 'division', header: 'Division', cell: (row) => row.divisionId },
              {
                id: 'severity',
                header: 'Severity',
                cell: (row) => row.diagnosis?.severity ?? NOT_RECORDED_LABEL,
              },
              {
                id: 'status',
                header: 'Status',
                cell: (row) => <CaseStatusBadge status={row.status} />,
              },
            ]}
          />
        </Card>
      </div>

      <Modal
        open={editOpen}
        title={`Edit Disease · ${disease.code}`}
        description="Update the draft revision. The active revision remains unchanged until publication."
        onClose={() => setEditOpen(false)}
        size="large"
        footer={(
          <>
            <Button
              variant="secondary"
              onClick={() => setEditOpen(false)}
              disabled={actions.saveCatalogDraft.isPending}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              form="disease-detail-draft-form"
              loading={actions.saveCatalogDraft.isPending}
            >
              Save Draft
            </Button>
          </>
        )}
      >
        <form
          id="disease-detail-draft-form"
          className={styles.form}
          onSubmit={(event) => void handleSaveDraft(event)}
        >
          {draftError && (
            <p className={styles.error} role="alert">
              {draftError}
            </p>
          )}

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
            availableSymptoms={catalogSymptoms}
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
        open={deactivateOpen}
        title="Deactivate disease"
        description={`Deactivate ${disease.name}? It will no longer be selectable for new diagnoses.`}
        onClose={() => setDeactivateOpen(false)}
        footer={(
          <>
            <Button
              variant="secondary"
              onClick={() => setDeactivateOpen(false)}
              disabled={actions.deactivateDisease.isPending}
            >
              Cancel
            </Button>

            <Button
              variant="destructive"
              type="submit"
              form="deactivate-disease-form"
              loading={actions.deactivateDisease.isPending}
            >
              Confirm Deactivation
            </Button>
          </>
        )}
      >
        <form
          id="deactivate-disease-form"
          className={styles.form}
          onSubmit={(event) => void handleDeactivate(event)}
        >
          {deactivateError && (
            <p className={styles.error} role="alert">
              {deactivateError}
            </p>
          )}

          <TextAreaField
            label="Reason for deactivation"
            value={deactivateReason}
            onChange={(event) => setDeactivateReason(event.target.value)}
            required
            rows={3}
          />
        </form>
      </Modal>
    </main>
  )
}
