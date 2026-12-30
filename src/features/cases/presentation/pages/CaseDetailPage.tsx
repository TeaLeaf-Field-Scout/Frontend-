import { useState } from 'react'
import { useParams } from 'react-router'

import {
  Badge,
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  Timeline,
  usePageBreadcrumbs,
  useToast,
} from '@/shared/components'

import { newIdempotencyKey } from '@/shared/api'

import {
  canCloseCase,
  canRecordDiagnosis,
} from '../../domain/rules'

import {
  casesErrorText,
  casesPaths,
  formatCaseDateTime,
} from '../components/format'

import {
  CaseStatusBadge,
  CasesQueryBoundary,
  SeverityBadge,
} from '../components/badges'
import { resolveDiseaseMetadata } from '../components/diseaseMetadata'
import { CaseFields, CaseIdLink } from '../components/parts'

import {
  useCaseRecord,
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/CaseDetailPage.module.css'

const NOT_RECORDED_LABEL = 'Not recorded'
const NOT_DIAGNOSED_LABEL = 'Not diagnosed'
const NOT_SPECIFIED_LABEL = 'Not specified'
const NOT_ASSIGNED_LABEL = 'Not assigned'
const NO_NOTES_LABEL = 'No notes'

/**
 * CASE-03: Case Detail.
 * Three-column layout matching the team design: Linked Evidence preview on the left,
 * Case details / Official diagnosis / Lifecycle timeline in the middle, and Actions on the right.
 */
export function CaseDetailPage() {
  const { caseId = '' } = useParams()

  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Assigned Cases', to: casesPaths.assigned },
    { label: caseId || 'Case Detail' },
  ])

  const caseQuery = useCaseRecord(caseId)
  const workspaceQuery = useCasesWorkspace()

  const { closeCase } = useCasesActions()
  const toast = useToast()

  const [closeDialogOpen, setCloseDialogOpen] = useState(false)

  async function handleCloseCase(
    record: NonNullable<typeof caseQuery.data>,
  ) {
    try {
      const closedCase = await closeCase.mutateAsync({
        caseId: record.id,
        meta: {
          idempotencyKey: newIdempotencyKey(),
          expectedVersion: record.version,
        },
      })

      toast.show({
        tone: 'success',
        title: 'Case closed',
        message: `Case ${closedCase.id} has been closed successfully.`,
      })

      setCloseDialogOpen(false)
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Could not close case',
        message: casesErrorText(error),
      })
    }
  }

  if (!caseId) {
    return (
      <EmptyState
        title="Case ID is missing"
        message="Open a valid Case record to view its details."
        icon="search"
      />
    )
  }

  return (
    <CasesQueryBoundary query={caseQuery} label="case details">
      {(caseRecord) => (
        <CasesQueryBoundary query={workspaceQuery} label="case workspace">
          {(workspace) => {
            const diagnosis = caseRecord.diagnosis

            const suspectedDisease = workspace.diseases.find(
              (disease) => disease.id === caseRecord.suspectedDiseaseId,
            )

            const confirmedDisease = diagnosis
              ? workspace.diseases.find(
                  (disease) => disease.id === diagnosis.diseaseId,
                )
              : undefined

            const suspectedDiseaseName =
              suspectedDisease?.activeRevision.name ??
              caseRecord.suspectedDiseaseId ??
              NOT_RECORDED_LABEL

            const confirmedDiseaseName = diagnosis
              ? confirmedDisease?.name ?? diagnosis.diseaseId
              : NOT_DIAGNOSED_LABEL

            const confirmedMetadata = confirmedDisease
              ? resolveDiseaseMetadata(confirmedDisease)
              : undefined

            const timelineItems = caseRecord.timeline.map((event) => ({
              id: event.id,
              title: event.summary,
              detail: [
                formatCaseDateTime(event.occurredAt),
                event.actorId ? `By ${event.actorId}` : undefined,
              ]
                .filter(Boolean)
                .join(' · '),
              state: 'done' as const,
            }))

            return (
              <main className={sharedStyles.page}>
                <PageHeader
                  title={`Case ${caseRecord.id}`}
                  subtitle={`${caseRecord.divisionId} (${caseRecord.estateId}) · ${caseRecord.observationId}`}
                  back={{
                    to: casesPaths.assigned,
                    label: 'Assigned Cases',
                  }}
                  actions={(
                    <div className={sharedStyles.actionsInline}>
                      <CaseStatusBadge status={caseRecord.status} />
                      <ButtonLink
                        to={casesPaths.evidence(caseRecord.id)}
                        variant="secondary"
                        icon="image"
                      >
                        Linked Evidence
                      </ButtonLink>
                      {canRecordDiagnosis(caseRecord) && (
                        <ButtonLink
                          to={casesPaths.diagnose(caseRecord.id)}
                          icon="check"
                        >
                          Record Diagnosis
                        </ButtonLink>
                      )}
                    </div>
                  )}
                />

                <div className={sharedStyles.caseGrid}>
                  {/* Column 1: Evidence Preview */}
                  <Card
                    title="Linked Evidence"
                    action={(
                      <CaseIdLink to={casesPaths.evidence(caseRecord.id)}>
                        Open viewer →
                      </CaseIdLink>
                    )}
                  >
                    <div className={sharedStyles.unavailable}>
                      <p>Evidence image unavailable.</p>
                    </div>

                    <div className={sharedStyles.evidenceMeta}>
                      <CaseFields
                        items={[
                          { label: 'Observation ID', value: caseRecord.observationId },
                          { label: 'Referral ID', value: caseRecord.referralId },
                          { label: 'Estate', value: caseRecord.estateId },
                          { label: 'Division', value: caseRecord.divisionId },
                        ]}
                      />
                    </div>
                  </Card>

                  {/* Column 2: Case Details, Official Diagnosis & Lifecycle */}
                  <div className={sharedStyles.stack}>
                    <Card title="Case information">
                      <CaseFields
                        items={[
                          { label: 'Case ID', value: caseRecord.id },
                          { label: 'Record version', value: caseRecord.version },
                          { label: 'Estate', value: caseRecord.estateId },
                          { label: 'Division', value: caseRecord.divisionId },
                        ]}
                      />

                      <h3 className={sharedStyles.subheading}>
                        Suspected vs. confirmed disease
                      </h3>

                      <div className={styles.diseaseComparison}>
                        <div className={sharedStyles.diseaseBox}>
                          <span className={sharedStyles.sectionEyebrow}>
                            Suspected disease
                          </span>
                          {suspectedDisease ? (
                            <CaseIdLink to={casesPaths.disease(suspectedDisease.id)}>
                              {suspectedDiseaseName}
                            </CaseIdLink>
                          ) : (
                            <strong>{suspectedDiseaseName}</strong>
                          )}
                        </div>

                        <div
                          className={
                            diagnosis
                              ? `${sharedStyles.diseaseBox} ${sharedStyles.diseaseBoxConfirmed}`
                              : sharedStyles.diseaseBox
                          }
                        >
                          <span className={sharedStyles.sectionEyebrow}>
                            Confirmed disease
                          </span>
                          {confirmedDisease ? (
                            <CaseIdLink to={casesPaths.disease(confirmedDisease.id)}>
                              {confirmedDiseaseName}
                            </CaseIdLink>
                          ) : (
                            <strong>{confirmedDiseaseName}</strong>
                          )}
                        </div>
                      </div>
                    </Card>

                    <Card title="Official diagnosis">
                      {diagnosis ? (
                        <div className={sharedStyles.stack}>
                          <div
                            className={`${sharedStyles.diseaseBox} ${sharedStyles.diseaseBoxConfirmed}`}
                          >
                            <span className={sharedStyles.sectionEyebrow}>
                              Confirmed · {diagnosis.id} · Catalog v{diagnosis.catalogVersion}
                            </span>
                            <h3 className={sharedStyles.diseaseTitle}>
                              {confirmedDiseaseName}
                            </h3>
                            <div className={sharedStyles.chips}>
                              <SeverityBadge severity={diagnosis.severity} />
                              <Badge tone="info">Catalog v{diagnosis.catalogVersion}</Badge>
                              {confirmedMetadata && (
                                <Badge tone="neutral">{confirmedMetadata.pathogen}</Badge>
                              )}
                            </div>
                          </div>

                          <CaseFields
                            items={[
                              { label: 'Disease', value: confirmedDiseaseName },
                              { label: 'Disease revision', value: diagnosis.diseaseRevisionId },
                              { label: 'Recorded by', value: diagnosis.recordedBy },
                              {
                                label: 'Recorded at',
                                value: formatCaseDateTime(diagnosis.recordedAt),
                              },
                            ]}
                          />

                          <div>
                            <h3 className={sharedStyles.subheading}>Clinical findings</h3>
                            <p className={styles.diagnosisText}>{diagnosis.clinicalFindings}</p>
                          </div>

                          <div>
                            <h3 className={sharedStyles.subheading}>Recommended action</h3>
                            <p className={styles.diagnosisText}>{diagnosis.recommendedAction}</p>
                          </div>

                          {caseRecord.followUpPlan && (
                            <div>
                              <h3 className={sharedStyles.subheading}>
                                Follow-up plan ({caseRecord.followUpPlan.priority})
                              </h3>

                              <CaseFields
                                items={[
                                  { label: 'Priority', value: caseRecord.followUpPlan.priority },
                                  {
                                    label: 'Due date',
                                    value: caseRecord.followUpPlan.dueDate
                                      ? formatCaseDateTime(caseRecord.followUpPlan.dueDate)
                                      : NOT_SPECIFIED_LABEL,
                                  },
                                  {
                                    label: 'Assigned to',
                                    value:
                                      caseRecord.followUpPlan.assignedTo ?? NOT_ASSIGNED_LABEL,
                                  },
                                  {
                                    label: 'Notes',
                                    value: caseRecord.followUpPlan.notes ?? NO_NOTES_LABEL,
                                  },
                                ]}
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <EmptyState
                          title="No diagnosis recorded"
                          message="A confirmed diagnosis has not been recorded for this Case."
                          icon="search"
                        />
                      )}
                    </Card>
                  </div>

                  {/* Column 3: Decision & Actions + Case Lifecycle */}
                  <div className={sharedStyles.stack}>
                    <Card title="Actions">
                      <div className={sharedStyles.decisionButtons}>
                        {canRecordDiagnosis(caseRecord) && (
                          <ButtonLink icon="check" to={casesPaths.diagnose(caseRecord.id)}>
                            Record Diagnosis
                          </ButtonLink>
                        )}
                        <ButtonLink
                          variant="secondary"
                          icon="image"
                          to={casesPaths.evidence(caseRecord.id)}
                        >
                          Linked Evidence
                        </ButtonLink>
                        <ButtonLink
                          variant="secondary"
                          icon="flask"
                          to={casesPaths.assistant}
                        >
                          Ask AI Assistant
                        </ButtonLink>
                        {canCloseCase(caseRecord) && (
                          <Button
                            variant="destructive"
                            icon="archive"
                            onClick={() => setCloseDialogOpen(true)}
                          >
                            Close Case
                          </Button>
                        )}
                      </div>
                    </Card>

                    <Card title="Case lifecycle">
                      {timelineItems.length > 0 ? (
                        <Timeline label="Case lifecycle history" items={timelineItems} />
                      ) : (
                        <EmptyState
                          title="No lifecycle events"
                          message="There are no recorded lifecycle events."
                          icon="search"
                        />
                      )}
                    </Card>
                  </div>
                </div>

                <ConfirmDialog
                  open={closeDialogOpen}
                  title="Close this Case?"
                  description={`You are about to close Case ${caseRecord.id}.`}
                  confirmLabel="Confirm close"
                  cancelLabel="Cancel"
                  destructive
                  pending={closeCase.isPending}
                  onConfirm={() => void handleCloseCase(caseRecord)}
                  onCancel={() => setCloseDialogOpen(false)}
                >
                  <p className={styles.confirmText}>
                    Closing this Case changes its status. Make sure the recorded
                    diagnosis and follow-up information are correct.
                  </p>
                </ConfirmDialog>
              </main>
            )
          }}
        </CasesQueryBoundary>
      )}
    </CasesQueryBoundary>
  )
}
