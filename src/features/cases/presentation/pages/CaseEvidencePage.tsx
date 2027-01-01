import { useState } from 'react'
import { useParams } from 'react-router'

import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  Toggle,
  usePageBreadcrumbs,
} from '@/shared/components'

import { canRecordDiagnosis } from '../../domain/rules'
import { casesPaths, formatCaseDateTime } from '../components/format'
import { CasesQueryBoundary } from '../components/badges'
import { resolveDiseaseMetadata } from '../components/diseaseMetadata'
import { CaseFields, CaseIdLink } from '../components/parts'
import { useCaseRecord, useCasesWorkspace } from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/CaseEvidencePage.module.css'

const DEFAULT_ZOOM = 100
const MIN_ZOOM = 50
const MAX_ZOOM = 200
const ZOOM_STEP = 25
const ROTATION_STEP = 90
const FULL_ROTATION = 360
const ACTIVE_DISEASE_STATUS = 'active' as const
const TRANSFORM_TRANSITION = 'transform 150ms ease'

/**
 * CASE-04: Linked Evidence.
 * Side-by-side field observation viewer and Disease Catalog reference comparator.
 */
export function CaseEvidencePage() {
  const { caseId = '' } = useParams()

  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'Assigned Cases', to: casesPaths.assigned },
    { label: caseId || 'Case', to: casesPaths.case(caseId) },
    { label: 'Linked Evidence' },
  ])

  const caseQuery = useCaseRecord(caseId)
  const workspaceQuery = useCasesWorkspace()

  const [selectedDiseaseId, setSelectedDiseaseId] = useState('')
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const [referenceZoom, setReferenceZoom] = useState(DEFAULT_ZOOM)
  const [rotation, setRotation] = useState(0)
  const [syncZoom, setSyncZoom] = useState(true)

  function adjustZoom(delta: number) {
    setZoom((current) => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current + delta))
      if (syncZoom) setReferenceZoom(next)
      return next
    })
  }

  function resetView() {
    setZoom(DEFAULT_ZOOM)
    setReferenceZoom(DEFAULT_ZOOM)
    setRotation(0)
  }

  if (!caseId) {
    return (
      <EmptyState
        title="Case ID is missing"
        message="Open a valid Case record to view linked evidence."
        icon="search"
      />
    )
  }

  return (
    <CasesQueryBoundary query={caseQuery} label="case details">
      {(caseRecord) => (
        <CasesQueryBoundary query={workspaceQuery} label="case workspace">
          {(workspace) => {
            const selectedDisease = workspace.diseases.find(
              (disease) => disease.id === selectedDiseaseId,
            )
            const displayedDisease = selectedDisease ?? workspace.diseases[0]
            const diseaseMeta = displayedDisease
              ? resolveDiseaseMetadata(displayedDisease)
              : undefined

            return (
              <main className={sharedStyles.page}>
                <PageHeader
                  title={`Linked Evidence · ${caseRecord.id}`}
                  subtitle={`${caseRecord.observationId} · ${caseRecord.divisionId}`}
                  back={{
                    to: casesPaths.case(caseRecord.id),
                    label: 'Case Details',
                  }}
                  actions={
                    canRecordDiagnosis(caseRecord) ? (
                      <ButtonLink icon="check" to={casesPaths.diagnose(caseRecord.id)}>
                        Record Diagnosis
                      </ButtonLink>
                    ) : undefined
                  }
                />

                <div className={sharedStyles.evidenceToolbar}>
                  <SelectField
                    label="Catalog disease"
                    value={displayedDisease?.id ?? ''}
                    options={workspace.diseases.map((disease) => ({
                      value: disease.id,
                      label: disease.name,
                      disabled: disease.status !== ACTIVE_DISEASE_STATUS,
                    }))}
                    onChange={(event) => setSelectedDiseaseId(event.target.value)}
                  />

                  <div className={sharedStyles.evidenceControls}>
                    <Button
                      variant="secondary"
                      icon="minus"
                      onClick={() => adjustZoom(-ZOOM_STEP)}
                      aria-label="Zoom out"
                    >
                      Out
                    </Button>
                    <span className={sharedStyles.zoomPill}>{zoom}%</span>
                    <Button
                      variant="secondary"
                      icon="plus"
                      onClick={() => adjustZoom(ZOOM_STEP)}
                      aria-label="Zoom in"
                    >
                      In
                    </Button>
                    <Button
                      variant="secondary"
                      icon="rotate"
                      onClick={() =>
                        setRotation((current) => (current + ROTATION_STEP) % FULL_ROTATION)
                      }
                    >
                      Rotate
                    </Button>
                    <Button
                      variant="secondary"
                      icon="refresh"
                      className={sharedStyles.resetButton}
                      onClick={resetView}
                    >
                      Reset
                    </Button>
                    <Toggle
                      label="Sync zoom"
                      checked={syncZoom}
                      onChange={(event) => setSyncZoom(event.target.checked)}
                    />
                  </div>
                </div>

                <div className={sharedStyles.compareGrid}>
                  <Card title={`Field Evidence · ${caseRecord.observationId}`}>
                    <div className={sharedStyles.evidenceViewport}>
                      <div
                        className={styles.evidenceStatus}
                        style={{
                          transform: `scale(${zoom / DEFAULT_ZOOM}) rotate(${rotation}deg)`,
                          transformOrigin: 'center center',
                          transition: TRANSFORM_TRANSITION,
                        }}
                      >
                        <Badge tone="warning">Evidence unavailable</Badge>
                        <p className={sharedStyles.note}>Evidence image unavailable.</p>
                      </div>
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

                    <EmptyState
                      title="No linked evidence files"
                      message="Captured observation evidence will appear here when available."
                      icon="image"
                    />
                  </Card>

                  <Card
                    title="Disease catalog comparator"
                    action={
                      displayedDisease ? (
                        <CaseIdLink to={casesPaths.disease(displayedDisease.id)}>
                          Open disease →
                        </CaseIdLink>
                      ) : undefined
                    }
                  >
                    {displayedDisease ? (
                      <div className={styles.diseaseDetails}>
                        <div className={sharedStyles.evidenceViewport}>
                          <div
                            className={sharedStyles.diseaseBox}
                            style={{
                              transform: `scale(${(syncZoom ? zoom : referenceZoom) / DEFAULT_ZOOM})`,
                              transformOrigin: 'center center',
                              transition: TRANSFORM_TRANSITION,
                            }}
                          >
                            <span className={sharedStyles.sectionEyebrow}>
                              Catalog reference · {displayedDisease.code}
                            </span>
                            <div className={styles.diseaseHeading}>
                              <h3 className={sharedStyles.diseaseTitle}>
                                {displayedDisease.name}
                              </h3>
                              <Badge
                                tone={
                                  displayedDisease.status === ACTIVE_DISEASE_STATUS
                                    ? 'success'
                                    : 'neutral'
                                }
                              >
                                {displayedDisease.status}
                              </Badge>
                            </div>
                            {diseaseMeta && (
                              <div className={sharedStyles.chips}>
                                <Badge tone={diseaseMeta.category === 'Algal' ? 'teal' : 'neutral'}>
                                  {diseaseMeta.category}
                                </Badge>
                                <Badge tone="neutral">{diseaseMeta.pathogen}</Badge>
                                <Badge tone="neutral">
                                  v{displayedDisease.activeRevision.versionNumber}
                                </Badge>
                              </div>
                            )}
                            <p className={styles.summary}>
                              {displayedDisease.activeRevision.summary}
                            </p>
                          </div>
                        </div>

                        <CaseFields
                          items={[
                            { label: 'Disease ID', value: displayedDisease.id },
                            {
                              label: 'Revision',
                              value: displayedDisease.activeRevision.revisionId,
                            },
                            {
                              label: 'Catalog version',
                              value: displayedDisease.activeRevision.versionNumber,
                            },
                            {
                              label: 'Last updated',
                              value: formatCaseDateTime(displayedDisease.activeRevision.updatedAt),
                            },
                          ]}
                        />

                        <h4 className={sharedStyles.subheading}>Associated symptoms</h4>
                        {displayedDisease.symptoms.length > 0 ? (
                          <div className={sharedStyles.symptomGrid}>
                            {displayedDisease.symptoms.map((symptom) => (
                              <div key={symptom.id} className={sharedStyles.symptomItem}>
                                <strong>{symptom.name}</strong>
                                {symptom.description && (
                                  <p className={sharedStyles.caption}>{symptom.description}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className={sharedStyles.note}>No symptoms listed.</p>
                        )}
                      </div>
                    ) : (
                      <EmptyState
                        title="No active catalog diseases"
                        message="No diseases available for comparison."
                        icon="search"
                      />
                    )}
                  </Card>
                </div>
              </main>
            )
          }}
        </CasesQueryBoundary>
      )}
    </CasesQueryBoundary>
  )
}
