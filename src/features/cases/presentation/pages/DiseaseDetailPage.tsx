import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'

import {
  Badge,
  Button,
  Card,
  DataTable,
  Modal,
  PageHeader,
  TextAreaField,
  TextField,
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

import {
  CaseFields,
} from '../components/parts'

import {
  useCatalogDisease,
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import styles from './styles/DiseaseDetailPage.module.css'

function serializeSymptoms(symptoms: readonly DiseaseSymptom[]) {
  return symptoms
    .map((symptom) =>
      `${symptom.id} | ${symptom.name} | ${symptom.description ?? ''}`,
    )
    .join('\n')
}

function serializeImages(images: readonly DiseaseReferenceImage[]) {
  return images
    .map((image) =>
      `${image.id} | ${image.url} | ${image.caption ?? ''}`,
    )
    .join('\n')
}

function parseSymptoms(value: string): DiseaseSymptom[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, name, description] = line
        .split('|')
        .map((part) => part.trim())

      return {
        id,
        name,
        ...(description ? { description } : {}),
      }
    })
}

function parseImages(
  value: string,
  diseaseId: string,
): DiseaseReferenceImage[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [id, url, caption] = line
        .split('|')
        .map((part) => part.trim())

      return {
        id: id || `${diseaseId}-REF-${index + 1}`,
        url,
        ...(caption ? { caption } : {}),
      }
    })
}

/**
 * CASE-08: Disease Detail.
 * Displays the clinical profile, symptoms, linked cases and disease actions.
 */
export function DiseaseDetailPage() {
  const { diseaseId = '' } = useParams()

  const diseaseQuery = useCatalogDisease(diseaseId as DiseaseId)
  const workspaceQuery = useCasesWorkspace()

  if (!diseaseId) {
    return <p role="alert">A disease ID is required.</p>
  }

  return (
    <CasesQueryBoundary query={diseaseQuery} label="disease details">
      {(disease) => (
        <CasesQueryBoundary
          query={workspaceQuery}
          label="Cases workspace"
        >
          {(workspace) => (
            <DiseaseDetailContent
              disease={disease}
              workspace={workspace}
            />
          )}
        </CasesQueryBoundary>
      )}
    </CasesQueryBoundary>
  )
}

function DiseaseDetailContent({
  disease,
  workspace,
}: {
  disease: CatalogDiseaseDetail
  workspace: CasesWorkspace
}) {
  const actions = useCasesActions()

  const [editOpen, setEditOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftSummary, setDraftSummary] = useState('')
  const [draftSymptoms, setDraftSymptoms] = useState('')
  const [draftImages, setDraftImages] = useState('')
  const [draftError, setDraftError] = useState('')

  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deactivateReason, setDeactivateReason] = useState('')
  const [deactivateError, setDeactivateError] = useState('')

  const linkedCases = workspace.cases.filter(
    (caseRecord) =>
      caseRecord.diagnosis?.diseaseId === disease.id,
  )

  function openEditDraft() {
    const revision = disease.draftRevision ?? disease.activeRevision

    setDraftName(revision.name)
    setDraftSummary(revision.summary)
    setDraftSymptoms(serializeSymptoms(revision.symptoms))
    setDraftImages(serializeImages(revision.referenceImages))
    setDraftError('')
    setEditOpen(true)
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const symptoms = parseSymptoms(draftSymptoms)

    if (symptoms.some((symptom) => !symptom.id || !symptom.name)) {
      setDraftError('Each symptom requires an ID and a name.')
      return
    }

    try {
      await actions.saveCatalogDraft.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: disease.activeRevision.versionNumber,
        diseaseId: disease.id,
        name: draftName.trim(),
        summary: draftSummary.trim(),
        symptoms,
        referenceImages: parseImages(draftImages, disease.id),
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
    <main className={styles.page}>
      <PageHeader
        title={disease.name}
        subtitle={`Disease Catalog · ${disease.code}`}
        back={{
          to: casesPaths.catalog,
          label: 'Disease Catalog',
        }}
        actions={
          <div className={styles.headerActions}>
            <CatalogStatusBadge status={disease.status} />

            <Button variant="secondary" onClick={openEditDraft}>
              Edit Draft
            </Button>

            {disease.status === 'active' && (
              <Button
                variant="destructive"
                onClick={() => {
                  setDeactivateError('')
                  setDeactivateOpen(true)
                }}
              >
                Deactivate
              </Button>
            )}
          </div>
        }
      />

      <div className={styles.contentGrid}>
        <Card title="Clinical Profile">
          <CaseFields
            items={[
              { label: 'Disease ID', value: disease.id },
              { label: 'Code', value: disease.code },
              {
                label: 'Version',
                value: disease.activeRevision.versionNumber,
              },
              {
                label: 'Revision',
                value: disease.activeRevision.revisionId,
              },
              {
                label: 'Updated',
                value: formatCaseDateTime(
                  disease.activeRevision.updatedAt,
                ),
              },
            ]}
          />

          {disease.draftRevision && (
            <Badge tone="warning">Draft revision available</Badge>
          )}

          <div className={styles.summary}>
            <h3>Clinical summary</h3>
            <p>{disease.activeRevision.summary}</p>
          </div>
        </Card>

        <Card title="Symptoms">
          <DataTable<DiseaseSymptom>
            caption="Disease symptoms"
            rows={disease.activeRevision.symptoms}
            rowKey={(row) => row.id}
            empty="No symptoms are recorded for this disease."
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
            ]}
          />
        </Card>

        <Card title="Linked Cases">
          <DataTable
            caption="Cases linked to this disease"
            rows={linkedCases}
            rowKey={(row) => row.id}
            empty="No diagnosed Cases are linked to this disease."
            columns={[
              {
                id: 'case',
                header: 'Case ID',
                cell: (row) => (
                  <Link to={casesPaths.case(row.id)}>
                    {row.id}
                  </Link>
                ),
              },
              {
                id: 'division',
                header: 'Division',
                cell: (row) => row.divisionId,
              },
              {
                id: 'severity',
                header: 'Severity',
                cell: (row) => (
                  row.diagnosis?.severity ?? 'Not recorded'
                ),
              },
              {
                id: 'status',
                header: 'Status',
                cell: (row) => (
                  <CaseStatusBadge status={row.status} />
                ),
              },
            ]}
          />
        </Card>
      </div>

      <Modal
        open={editOpen}
        title="Edit Disease Draft"
        description="Update the draft revision. The active revision remains unchanged until publication."
        onClose={() => setEditOpen(false)}
        size="large"
        footer={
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
        }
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
            hint="One image per line: ID | URL | Caption"
          />
        </form>
      </Modal>

      <Modal
        open={deactivateOpen}
        title="Deactivate disease"
        description={`Deactivate ${disease.name}? It will no longer be selectable for new diagnoses.`}
        onClose={() => setDeactivateOpen(false)}
        footer={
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
        }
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