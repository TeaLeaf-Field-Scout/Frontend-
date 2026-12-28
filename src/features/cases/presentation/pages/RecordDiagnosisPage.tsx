import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import { Button, ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import {
  CasesQueryBoundary,
  CaseStatusBadge,
  CatalogStatusBadge,
} from '../components/badges'
import { casesPaths } from '../components/format'
import { CaseFields } from '../components/parts'
import {
  useCaseRecord,
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'
import type {
  CatalogDiseaseDetail,
  CaseRecord,
  DiagnosisSeverity,
  FollowUpPriority,
} from '../../domain/models'
import sharedStyles from '../components/cases.module.css'
import styles from './styles/RecordDiagnosisPage.module.css'

const SEVERITIES: readonly DiagnosisSeverity[] = [
  'Low',
  'Moderate',
  'High',
  'Critical',
]

const FOLLOW_UP_PRIORITIES: readonly FollowUpPriority[] = ['P1', 'P2', 'P3']
const ACTIVE_DISEASE_STATUS = 'active' as const
const AWAITING_DIAGNOSIS_STATUS = 'awaiting_diagnosis' as const
const DEFAULT_SEVERITY: DiagnosisSeverity = 'Moderate'
const DEFAULT_FOLLOW_UP_PRIORITY: FollowUpPriority = 'P2'

/** Clinical diagnosis submission form with active disease reference and optional follow-up plan. */
function RecordDiagnosisForm({
  caseRecord,
  diseases,
}: {
  caseRecord: CaseRecord
  diseases: readonly CatalogDiseaseDetail[]
}) {
  const navigate = useNavigate()
  const { recordDiagnosis } = useCasesActions()

  const activeDiseases = diseases.filter(
    (disease) => disease.status === ACTIVE_DISEASE_STATUS,
  )

  const initialDisease =
    activeDiseases.find(
      (disease) => disease.id === caseRecord.suspectedDiseaseId,
    ) ?? activeDiseases[0]

  const [selectedDiseaseId, setSelectedDiseaseId] = useState(
    initialDisease?.id ?? '',
  )
  const [severity, setSeverity] = useState<DiagnosisSeverity>(DEFAULT_SEVERITY)
  const [confirmedSymptomIds, setConfirmedSymptomIds] = useState<string[]>([])
  const [clinicalFindings, setClinicalFindings] = useState('')
  const [recommendedAction, setRecommendedAction] = useState('')
  const [includeFollowUp, setIncludeFollowUp] = useState(false)
  const [followUpPriority, setFollowUpPriority] =
    useState<FollowUpPriority>(DEFAULT_FOLLOW_UP_PRIORITY)
  const [followUpDueDate, setFollowUpDueDate] = useState('')
  const [followUpNotes, setFollowUpNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const selectedDisease = activeDiseases.find(
    (disease) => disease.id === selectedDiseaseId,
  )

  const symptoms = selectedDisease?.activeRevision.symptoms ?? []

  function toggleSymptom(symptomId: string) {
    setConfirmedSymptomIds((current) =>
      current.includes(symptomId)
        ? current.filter((id) => id !== symptomId)
        : [...current, symptomId],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    if (!selectedDisease) {
      setErrorMessage('Please select an active catalog disease.')
      return
    }

    if (!clinicalFindings.trim()) {
      setErrorMessage('Clinical findings are required.')
      return
    }

    if (!recommendedAction.trim()) {
      setErrorMessage('Please enter the recommended action.')
      return
    }

    try {
      await recordDiagnosis.mutateAsync({
        caseId: caseRecord.id,
        diseaseId: selectedDisease.id,
        severity,
        confirmedSymptomIds,
        clinicalFindings: clinicalFindings.trim(),
        recommendedAction: recommendedAction.trim(),
        ...(includeFollowUp
          ? {
              followUpPlan: {
                priority: followUpPriority,
                ...(followUpDueDate ? { dueDate: followUpDueDate } : {}),
                ...(followUpNotes.trim() ? { notes: followUpNotes.trim() } : {}),
              },
            }
          : {}),
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: caseRecord.version,
      })

      void navigate(casesPaths.confirmDiagnosis(caseRecord.id))
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to record the diagnosis. Please try again.',
      )
    }
  }

  if (caseRecord.status !== AWAITING_DIAGNOSIS_STATUS) {
    return (
      <Card title="Diagnosis unavailable">
        <section className={styles.notice}>
          <h2>Diagnosis cannot be recorded</h2>
          <p>This case is not awaiting diagnosis.</p>
          <CaseStatusBadge status={caseRecord.status} />
        </section>
      </Card>
    )
  }

  return (
    <form className={sharedStyles.decisionGrid} onSubmit={handleSubmit}>
      <div className={sharedStyles.stack}>
        <Card title="Case information">
          <CaseFields
            items={[
              { label: 'Case ID', value: caseRecord.id },
              { label: 'Observation ID', value: caseRecord.observationId },
              { label: 'Estate ID', value: caseRecord.estateId },
              { label: 'Division ID', value: caseRecord.divisionId },
              { label: 'Status', value: <CaseStatusBadge status={caseRecord.status} /> },
            ]}
          />
        </Card>

        {selectedDisease && (
          <Card title="Selected disease reference">
            <div className={sharedStyles.diseaseBox}>
              <span className={sharedStyles.sectionEyebrow}>
                {selectedDisease.code} · Revision v{selectedDisease.activeRevision.versionNumber}
              </span>
              <div className={styles.diseaseHeading}>
                <strong className={sharedStyles.diseaseTitle}>
                  {selectedDisease.name}
                </strong>
                <CatalogStatusBadge status={selectedDisease.status} />
              </div>
              <p className={sharedStyles.note}>
                {selectedDisease.activeRevision.summary}
              </p>
            </div>
          </Card>
        )}
      </div>

      <div className={sharedStyles.stack}>
        <Card title="Diagnosis details">
          <div className={sharedStyles.stack}>
            <label className={styles.field}>
              <span>Catalog disease</span>
              <select
                value={selectedDiseaseId}
                onChange={(event) => {
                  setSelectedDiseaseId(event.target.value)
                  setConfirmedSymptomIds([])
                }}
                required
                disabled={activeDiseases.length === 0}
              >
                {activeDiseases.length === 0 ? (
                  <option value="">No active diseases available</option>
                ) : (
                  activeDiseases.map((disease) => (
                    <option key={disease.id} value={disease.id}>
                      {disease.code} — {disease.name}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className={styles.field}>
              <span>Severity</span>
              <select
                value={severity}
                onChange={(event) =>
                  setSeverity(event.target.value as DiagnosisSeverity)
                }
              >
                {SEVERITIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className={styles.symptoms}>
              <legend>Confirmed symptoms</legend>
              {symptoms.length === 0 ? (
                <p>No symptoms are listed for this disease revision.</p>
              ) : (
                symptoms.map((symptom) => (
                  <label key={symptom.id} className={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={confirmedSymptomIds.includes(symptom.id)}
                      onChange={() => toggleSymptom(symptom.id)}
                    />
                    <span>
                      <strong>{symptom.name}</strong>
                      {symptom.description && <small>{symptom.description}</small>}
                    </span>
                  </label>
                ))
              )}
            </fieldset>

            <label className={styles.field}>
              <span>Clinical findings</span>
              <textarea
                value={clinicalFindings}
                onChange={(event) => setClinicalFindings(event.target.value)}
                rows={4}
                placeholder="Describe the observed clinical findings..."
                required
              />
            </label>

            <label className={styles.field}>
              <span>Recommended action</span>
              <textarea
                value={recommendedAction}
                onChange={(event) => setRecommendedAction(event.target.value)}
                rows={3}
                placeholder="Enter the recommended action..."
                required
              />
            </label>
          </div>
        </Card>

        <Card title="Follow-up plan">
          <div className={sharedStyles.stack}>
            <label className={styles.followUpToggle}>
              <input
                type="checkbox"
                checked={includeFollowUp}
                onChange={(event) => setIncludeFollowUp(event.target.checked)}
              />
              <span>
                <strong>Add follow-up plan</strong>
                <small>Optional monitoring details.</small>
              </span>
            </label>

            {includeFollowUp && (
              <div className={styles.followUpFields}>
                <label className={styles.field}>
                  <span>Follow-up priority</span>
                  <select
                    value={followUpPriority}
                    onChange={(event) =>
                      setFollowUpPriority(event.target.value as FollowUpPriority)
                    }
                  >
                    {FOLLOW_UP_PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {priority}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>Due date</span>
                  <input
                    type="date"
                    value={followUpDueDate}
                    onChange={(event) => setFollowUpDueDate(event.target.value)}
                  />
                </label>

                <label className={styles.field}>
                  <span>Follow-up notes</span>
                  <textarea
                    value={followUpNotes}
                    onChange={(event) => setFollowUpNotes(event.target.value)}
                    rows={3}
                    placeholder="Enter optional follow-up notes..."
                  />
                </label>
              </div>
            )}
          </div>
        </Card>

        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}

        <div className={styles.actions}>
          <ButtonLink variant="secondary" to={casesPaths.case(caseRecord.id)}>
            Cancel
          </ButtonLink>
          <Button
            type="submit"
            icon="check"
            loading={recordDiagnosis.isPending}
            disabled={
              recordDiagnosis.isPending ||
              !selectedDisease ||
              !clinicalFindings.trim() ||
              !recommendedAction.trim()
            }
          >
            {recordDiagnosis.isPending ? 'Recording...' : 'Record diagnosis'}
          </Button>
        </div>
      </div>
    </form>
  )
}

/**
 * CASE-05: Record Diagnosis.
 * Captures expert clinical findings against an active catalog disease and optional follow-up plan.
 */
export function RecordDiagnosisPage() {
  const { caseId = '' } = useParams()
  const caseQuery = useCaseRecord(caseId)
  const workspaceQuery = useCasesWorkspace()

  if (!caseId) {
    return (
      <EmptyState
        title="Case ID is missing"
        message="A case ID is required."
        icon="search"
      />
    )
  }

  return (
    <main className={sharedStyles.page}>
      <PageHeader
        title="Record diagnosis"
        subtitle={`Case ${caseId}`}
        back={{ to: casesPaths.case(caseId), label: 'Case Details' }}
        actions={
          <ButtonLink variant="secondary" icon="image" to={casesPaths.evidence(caseId)}>
            Linked Evidence
          </ButtonLink>
        }
      />

      <CasesQueryBoundary query={caseQuery} label="case record">
        {(caseRecord) => (
          <CasesQueryBoundary query={workspaceQuery} label="disease catalog">
            {(workspace) => (
              <RecordDiagnosisForm
                caseRecord={caseRecord}
                diseases={workspace.diseases}
              />
            )}
          </CasesQueryBoundary>
        )}
      </CasesQueryBoundary>
    </main>
  )
}
