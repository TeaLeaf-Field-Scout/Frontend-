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
} from '@/shared/components'

import { canRecordDiagnosis } from '../../domain/rules'
import { casesPaths, formatCaseDateTime } from '../components/format'
import { CasesQueryBoundary } from '../components/badges'
import { CaseFields } from '../components/parts'
import { useCaseRecord, useCasesWorkspace } from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/CaseEvidencePage.module.css'

const DEFAULT_ZOOM = 100
const MIN_ZOOM = 50
const MAX_ZOOM = 200
const ZOOM_STEP = 25
const ROTATION_STEP = 90
const FULL_ROTATION = 360

/**
 * CASE-04: Linked Evidence.
 * Displays observation metadata, image comparison controls, and disease catalog reference.
 */
export function CaseEvidencePage() {
  const { caseId } = useParams()

  const caseQuery = useCaseRecord(caseId ?? '')
  const workspaceQuery = useCasesWorkspace()

  const [selectedDiseaseId, setSelectedDiseaseId] = useState('')
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const [rotation, setRotation] = useState(0)
  const [syncZoom, setSyncZoom] = useState(true)

  function adjustZoom(delta: number) {
    setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current + delta)))
  }

  function resetView() {
    setZoom(DEFAULT_ZOOM)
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
                      disabled: disease.status !== 'active',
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
                      onClick={() => setRotation((current) => (current + ROTATION_STEP) % FULL_ROTATION)}
                    >
                      Rotate
                    </Button>
                    <Button variant="ghost" icon="refresh" onClick={resetView}>
                      Reset
                    </Button>
                    <Toggle
                      label="Sync zoom"
                      checked={syncZoom}
                      onChange={(event) => setSyncZoom(event.target.checked)}
                    />
                  </div>
                </div>

                <div className={sharedStyles.caseGrid}>
                  <Card title="Observation information">
                    <CaseFields
                      items={[
                        { label: 'Observation ID', value: caseRecord.observationId },
                        { label: 'Referral ID', value: caseRecord.referralId },
                        { label: 'Estate', value: caseRecord.estateId },
                        { label: 'Division', value: caseRecord.divisionId },
                      ]}
                    />

                    <div
                      className={styles.evidenceStatus}
                      style={{
                        transform: `scale(${zoom / DEFAULT_ZOOM}) rotate(${rotation}deg)`,
                        transformOrigin: 'center center',
                        transition: 'transform 150ms ease',
                      }}
                    >
                      <Badge tone="warning">Evidence unavailable</Badge>
                      <p className={sharedStyles.note}>Evidence image unavailable.</p>
                    </div>

                    <EmptyState
                      title="No linked evidence files"
                      message="Captured observation evidence will appear here when available."
                      icon="image"
                    />
                  </Card>

                  <Card title="Disease catalog comparator">
                    {displayedDisease ? (
                      <div className={styles.diseaseDetails}>
                        <div className={styles.diseaseHeading}>
                          <h3>{displayedDisease.name}</h3>
                          <Badge
                            tone={displayedDisease.status === 'active' ? 'success' : 'neutral'}
                          >
                            {displayedDisease.status}
                          </Badge>
                        </div>

                        <CaseFields
                          items={[
                            { label: 'Disease ID', value: displayedDisease.id },
                            { label: 'Revision', value: displayedDisease.activeRevision.revisionId },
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

                        <h4 className={sharedStyles.subheading}>Clinical summary</h4>
                        <p className={styles.summary}>{displayedDisease.activeRevision.summary}</p>

                        <h4 className={sharedStyles.subheading}>Associated symptoms</h4>
                        {displayedDisease.symptoms.length > 0 ? (
                          <ul className={styles.symptomList}>
                            {displayedDisease.symptoms.map((symptom) => (
                              <li key={symptom.id}>
                                <strong>{symptom.name}</strong>
                                <span>{symptom.description}</span>
                              </li>
                            ))}
                          </ul>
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
