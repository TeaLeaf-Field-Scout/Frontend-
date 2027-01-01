import { useParams } from 'react-router'

import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  usePageBreadcrumbs,
} from '@/shared/components'
import {
  CasesQueryBoundary,
  CaseStatusBadge,
  SeverityBadge,
} from '../components/badges'
import { resolveDiseaseMetadata } from '../components/diseaseMetadata'
import { casesPaths, formatCaseDateTime } from '../components/format'
import { CaseFields } from '../components/parts'
import { useCaseRecord, useCasesWorkspace } from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/ConfirmDiagnosisPage.module.css'

const NOT_SPECIFIED_LABEL = 'Not specified'
const NO_NOTES_LABEL = 'No notes'

/**
 * CASE-06: Confirm Diagnosis.
 * Displays the recorded diagnosis summary, pinned catalog version, and follow-up plan.
 */
export function ConfirmDiagnosisPage() {
  const { caseId = '' } = useParams()

  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Assigned Cases', to: casesPaths.assigned },
    { label: caseId || 'Case', to: casesPaths.case(caseId) },
    { label: 'Confirm Diagnosis' },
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
        title="Diagnosis recorded successfully"
        subtitle={`Case ${caseId}`}
        back={{ to: casesPaths.case(caseId), label: 'Case Details' }}
      />

      <CasesQueryBoundary query={caseQuery} label="case record">
        {(caseRecord) => (
          <CasesQueryBoundary query={workspaceQuery} label="disease catalog">
            {(workspace) => {
              const diagnosis = caseRecord.diagnosis

              if (!diagnosis) {
                return (
                  <Card title="Diagnosis status">
                    <section className={styles.notice} role="status">
                      <h2>Diagnosis not available</h2>
                      <p>
                        The saved diagnosis could not be found in this Case record.
                      </p>
                      <ButtonLink to={casesPaths.case(caseRecord.id)}>
                        View Case details
                      </ButtonLink>
                    </section>
                  </Card>
                )
              }

              const disease = workspace.diseases.find(
                (item) => item.id === diagnosis.diseaseId,
              )
              const diseaseMeta = disease ? resolveDiseaseMetadata(disease) : undefined

              const confirmedSymptoms =
                disease?.activeRevision.symptoms.filter((symptom) =>
                  diagnosis.confirmedSymptomIds.includes(symptom.id),
                ) ?? []

              return (
                <div className={sharedStyles.decisionGrid}>
                  <div className={sharedStyles.stack}>
                    <Card title="Case Summary">
                      <CaseFields
                        items={[
                          { label: 'Case ID', value: caseRecord.id },
                          {
                            label: 'Case status',
                            value: <CaseStatusBadge status={caseRecord.status} />,
                          },
                          { label: 'Diagnosis ID', value: diagnosis.id },
                          { label: 'Pinned version', value: `Catalog v${diagnosis.catalogVersion}` },
                        ]}
                      />
                    </Card>

                    <div className={sharedStyles.decisionButtons}>
                      <ButtonLink icon="check" to={casesPaths.case(caseRecord.id)}>
                        View Case details
                      </ButtonLink>
                      <ButtonLink variant="secondary" to={casesPaths.dashboard}>
                        Return to Cases
                      </ButtonLink>
                    </div>
                  </div>

                  <div className={sharedStyles.stack}>
                    <Card title="Confirmed diagnosis">
                      <div className={sharedStyles.stack}>
                        <div
                          className={`${sharedStyles.diseaseBox} ${sharedStyles.diseaseBoxConfirmed}`}
                        >
                          <span className={sharedStyles.sectionEyebrow}>
                            Confirmed disease · {disease?.code ?? diagnosis.diseaseId} · {diagnosis.diseaseRevisionId}
                          </span>
                          <h3 className={sharedStyles.diseaseTitle}>
                            {disease?.name ?? diagnosis.diseaseId}
                          </h3>
                          <div className={sharedStyles.chips}>
                            <SeverityBadge severity={diagnosis.severity} />
                            {diseaseMeta && <Badge tone="neutral">{diseaseMeta.pathogen}</Badge>}
                            <Badge tone="teal">Catalog v{diagnosis.catalogVersion}</Badge>
                          </div>
                        </div>

                        <CaseFields
                          items={[
                            { label: 'Catalog version', value: `v${diagnosis.catalogVersion}` },
                            { label: 'Recorded by', value: diagnosis.recordedBy },
                            {
                              label: 'Recorded at',
                              value: formatCaseDateTime(diagnosis.recordedAt),
                            },
                          ]}
                        />

                        <div>
                          <h3 className={sharedStyles.subheading}>Confirmed symptoms</h3>
                          {diagnosis.confirmedSymptomIds.length > 0 ? (
                            <div className={sharedStyles.chips}>
                              {diagnosis.confirmedSymptomIds.map((id) => {
                                const symptom = confirmedSymptoms.find((item) => item.id === id)
                                return (
                                  <Badge key={id} tone="neutral">
                                    {symptom?.name ?? id}
                                  </Badge>
                                )
                              })}
                            </div>
                          ) : (
                            <p className={sharedStyles.note}>No symptoms were selected.</p>
                          )}
                        </div>

                        <div>
                          <h3 className={sharedStyles.subheading}>Clinical findings</h3>
                          <p className={sharedStyles.note}>{diagnosis.clinicalFindings}</p>
                        </div>

                        <div>
                          <h3 className={sharedStyles.subheading}>Recommended action</h3>
                          <p className={sharedStyles.note}>{diagnosis.recommendedAction}</p>
                        </div>
                      </div>
                    </Card>

                    {caseRecord.followUpPlan && (
                      <Card title="Follow-up plan">
                        <CaseFields
                          items={[
                            { label: 'Priority', value: caseRecord.followUpPlan.priority },
                            {
                              label: 'Due date',
                              value: caseRecord.followUpPlan.dueDate
                                ? formatCaseDateTime(caseRecord.followUpPlan.dueDate)
                                : NOT_SPECIFIED_LABEL,
                            },
                          ]}
                        />
                        <h3 className={sharedStyles.subheading}>Notes</h3>
                        <p className={sharedStyles.note}>
                          {caseRecord.followUpPlan.notes ?? NO_NOTES_LABEL}
                        </p>
                      </Card>
                    )}
                  </div>
                </div>
              )
            }}
          </CasesQueryBoundary>
        )}
      </CasesQueryBoundary>
    </main>
  )
}
