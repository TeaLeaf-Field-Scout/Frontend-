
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

import { CaseFields } from '../components/parts'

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
 * Displays Case metadata, diagnosis, disease information and lifecycle.
 */
export function CaseDetailPage() {
  const { caseId } = useParams()

  const caseQuery = useCaseRecord(caseId ?? '')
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
    <CasesQueryBoundary
      query={caseQuery}
      label="case details"
    >
      {(caseRecord) => (
        <CasesQueryBoundary
          query={workspaceQuery}
          label="case workspace"
        >
          {(workspace) => {
            const diagnosis = caseRecord.diagnosis

            // Keep suspected and confirmed diseases separate.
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
                  subtitle="Case information, official diagnosis and lifecycle."
                  back={{
                    to: casesPaths.assigned,
                    label: 'Assigned Cases',
                  }}
                  actions={
                    <div className={sharedStyles.actionsInline}>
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
                  }
                />

                <div className={styles.statusRow}>
                  <CaseStatusBadge status={caseRecord.status} />
                  <span className={styles.version}>
                    Record version: {caseRecord.version}
                  </span>
                </div>

                <div className={sharedStyles.caseGrid}>
                  {/* Case metadata and disease comparison. */}
                  <Card title="Case information">
                    <CaseFields
                      items={[
                        {
                          label: 'Case ID',
                          value: caseRecord.id,
                        },
                        {
                          label: 'Referral ID',
                          value: caseRecord.referralId,
                        },
                        {
                          label: 'Observation ID',
                          value: caseRecord.observationId,
                        },
                        {
                          label: 'Estate',
                          value: caseRecord.estateId,
                        },
                        {
                          label: 'Division',
                          value: caseRecord.divisionId,
                        },
                        {
                          label: 'Record version',
                          value: caseRecord.version,
                        },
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
                        <strong>{suspectedDiseaseName}</strong>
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
                        <strong>{confirmedDiseaseName}</strong>
                      </div>
                    </div>
                  </Card>

                  {/* Official diagnosis. */}
                  <Card title="Official diagnosis">
                    {diagnosis ? (
                      <div className={sharedStyles.stack}>
                        <div
                          className={`${sharedStyles.diseaseBox} ${sharedStyles.diseaseBoxConfirmed}`}
                        >
                          <span className={sharedStyles.sectionEyebrow}>
                            Confirmed diagnosis · {diagnosis.id}
                          </span>
                          <h3 className={sharedStyles.diseaseTitle}>
                            {confirmedDiseaseName}
                          </h3>
                          <div className={styles.diagnosisBadges}>
                            <SeverityBadge severity={diagnosis.severity} />

                            <Badge tone="info">
                              Catalog v{diagnosis.catalogVersion}
                            </Badge>
                          </div>
                        </div>

                        <CaseFields
                          items={[
                            {
                              label: 'Disease',
                              value: confirmedDiseaseName,
                            },
                            {
                              label: 'Disease revision',
                              value: diagnosis.diseaseRevisionId,
                            },
                            {
                              label: 'Recorded by',
                              value: diagnosis.recordedBy,
                            },
                            {
                              label: 'Recorded at',
                              value: formatCaseDateTime(diagnosis.recordedAt),
                            },
                          ]}
                        />

                        <div>
                          <h3 className={sharedStyles.subheading}>
                            Clinical findings
                          </h3>
                          <p className={styles.diagnosisText}>
                            {diagnosis.clinicalFindings}
                          </p>
                        </div>

                        <div>
                          <h3 className={sharedStyles.subheading}>
                            Recommended action
                          </h3>
                          <p className={styles.diagnosisText}>
                            {diagnosis.recommendedAction}
                          </p>
                        </div>

                        {caseRecord.followUpPlan && (
                          <div>
                            <h3 className={sharedStyles.subheading}>
                              Follow-up plan
                            </h3>

                            <CaseFields
                              items={[
                                {
                                  label: 'Priority',
                                  value: caseRecord.followUpPlan.priority,
                                },
                                {
                                  label: 'Due date',
                                  value: caseRecord.followUpPlan.dueDate
                                    ? formatCaseDateTime(
                                        caseRecord.followUpPlan.dueDate,
                                      )
                                    : NOT_SPECIFIED_LABEL,
                                },
                                {
                                  label: 'Assigned to',
                                  value:
                                    caseRecord.followUpPlan.assignedTo ??
                                    NOT_ASSIGNED_LABEL,
                                },
                                {
                                  label: 'Notes',
                                  value:
                                    caseRecord.followUpPlan.notes ??
                                    NO_NOTES_LABEL,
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

                  {/* Case lifecycle. */}
                  <Card title="Case lifecycle">
                    {timelineItems.length > 0 ? (
                      <Timeline
                        label="Case lifecycle history"
                        items={timelineItems}
                      />
                    ) : (
                      <EmptyState
                        title="No lifecycle events"
                        message="There are no recorded lifecycle events."
                        icon="search"
                      />
                    )}
                  </Card>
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
                    Closing this Case changes its status. Make sure the
                    recorded diagnosis and follow-up information are correct.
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
