import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  EmptyState,
  PageHeader,
  SelectField,
  TextAreaField,
  TextField,
  usePageBreadcrumbs,
} from '@/shared/components'
import {
  CasesQueryBoundary,
  CaseStatusBadge,
  CatalogStatusBadge,
} from '../components/badges'
import { resolveDiseaseMetadata } from '../components/diseaseMetadata'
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
  const selectedMeta = selectedDisease ? resolveDiseaseMetadata(selectedDisease) : undefined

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
        <Card title="Case Summary">
          <CaseFields
            items={[
              { label: 'Case ID', value: caseRecord.id },
              { label: 'Status', value: <CaseStatusBadge status={caseRecord.status} /> },
              { label: 'Observation ID', value: caseRecord.observationId },
              { label: 'Estate ID', value: caseRecord.estateId },
              { label: 'Division ID', value: caseRecord.divisionId },
            ]}
          />
        </Card>

        {selectedDisease && (
          <Card title={`Reference · ${selectedDisease.name}`}>
            <div className={sharedStyles.diseaseBox}>
              <span className={sharedStyles.sectionEyebrow}>
                {selectedDisease.code} · Catalog v{selectedDisease.activeRevision.versionNumber}
              </span>
              <div className={sharedStyles.chips}>
                <CatalogStatusBadge status={selectedDisease.status} />
                {selectedMeta && <Badge tone="neutral">{selectedMeta.pathogen}</Badge>}
                {selectedMeta && (
                  <Badge tone={selectedMeta.category === 'Algal' ? 'teal' : 'neutral'}>
                    {selectedMeta.category}
                  </Badge>
                )}
              </div>
              <p className={sharedStyles.note}>
                {selectedDisease.activeRevision.summary}
              </p>
            </div>
          </Card>
        )}
      </div>

      <div className={sharedStyles.stack}>
        <Card title="Diagnosis Details">
          <div className={sharedStyles.form}>
            <div className={sharedStyles.split}>
              <SelectField
                label="Catalog disease"
                value={selectedDiseaseId}
                disabled={activeDiseases.length === 0}
                onChange={(event) => {
                  setSelectedDiseaseId(event.target.value)
                  setConfirmedSymptomIds([])
                }}
                options={
                  activeDiseases.length === 0
                    ? [{ value: '', label: 'No active diseases available' }]
                    : activeDiseases.map((disease) => ({
                        value: disease.id,
                        label: `${disease.code} — ${disease.name}`,
                      }))
                }
              />

              <SelectField
                label="Severity"
                value={severity}
                onChange={(event) =>
                  setSeverity(event.target.value as DiagnosisSeverity)
                }
                options={SEVERITIES.map((item) => ({
                  value: item,
                  label: item,
                }))}
              />
            </div>

            <div>
              <p className={sharedStyles.subheading}>Confirmed symptoms</p>
              {symptoms.length === 0 ? (
                <p className={sharedStyles.note}>
                  No symptoms are listed for this disease revision.
                </p>
              ) : (
                <div className={sharedStyles.symptomGrid}>
                  {symptoms.map((symptom) => (
                    <div key={symptom.id} className={sharedStyles.symptomItem}>
                      <Checkbox
                        label={symptom.name}
                        description={symptom.description}
                        checked={confirmedSymptomIds.includes(symptom.id)}
                        onChange={() => toggleSymptom(symptom.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <TextAreaField
              label="Clinical findings"
              rows={4}
              value={clinicalFindings}
              placeholder="Describe the observed clinical findings..."
              onChange={(event) => setClinicalFindings(event.target.value)}
            />

            <TextAreaField
              label="Recommended action"
              rows={3}
              value={recommendedAction}
              placeholder="Enter the recommended action..."
              onChange={(event) => setRecommendedAction(event.target.value)}
            />
          </div>
        </Card>

        <Card title="Follow-up plan">
          <div className={sharedStyles.stack}>
            <Checkbox
              label="Add follow-up plan"
              description="Optional monitoring details for the supervisor."
              checked={includeFollowUp}
              onChange={(event) => setIncludeFollowUp(event.target.checked)}
            />

            {includeFollowUp && (
              <div className={sharedStyles.form}>
                <div className={sharedStyles.split}>
                  <SelectField
                    label="Follow-up priority"
                    value={followUpPriority}
                    onChange={(event) =>
                      setFollowUpPriority(event.target.value as FollowUpPriority)
                    }
                    options={FOLLOW_UP_PRIORITIES.map((priority) => ({
                      value: priority,
                      label: priority,
                    }))}
                  />

                  <TextField
                    label="Due date"
                    type="date"
                    value={followUpDueDate}
                    onChange={(event) => setFollowUpDueDate(event.target.value)}
                  />
                </div>

                <TextAreaField
                  label="Follow-up notes"
                  rows={3}
                  value={followUpNotes}
                  placeholder="Enter optional follow-up notes..."
                  onChange={(event) => setFollowUpNotes(event.target.value)}
                />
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

  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Assigned Cases', to: casesPaths.assigned },
    { label: caseId || 'Case', to: casesPaths.case(caseId) },
    { label: 'Record Diagnosis' },
  ])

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
