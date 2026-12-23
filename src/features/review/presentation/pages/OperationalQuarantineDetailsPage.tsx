import { useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { Badge, Banner, Button, ButtonLink, Card, DataTable, EmptyState, Modal, PageHeader, TextAreaField, Timeline } from '@/shared/components'
import { AssignmentActivity } from '../../assignment/presentation/AssignmentActivity'
import { AssignmentDetails } from '../../assignment/presentation/AssignmentDetails'
import { AssignmentDraftForm } from '../../assignment/presentation/AssignmentDraftForm'
import { assignmentStatuses, type AssignmentStatus } from '../../assignment/presentation/assignmentListModel'
import type { AssignmentDraftOptions } from '../../assignment/presentation/assignmentDraftFormModel'
import { assignmentDraftEditOptions } from '../../assignment/dev/assignmentDraftPreviewOptions'
import { assignmentWorkspace } from '../../assignment/dev/assignmentPreviewWorkspace'
import { divisionQuarantinePath } from '../../dev/reviewPreviewPaths'
import { quarantineAssignmentDetailPath, quarantineAssignmentFormPath, quarantineAssignmentHistoryPath, quarantineDetailPath } from '../../dev/quarantinePreviewPaths'
import { quarantinePair, recordedQuarantineDiagnosis, relatedQuarantineAssignments, resolveOperationalQuarantine } from '../../dev/quarantineReadModel'
import type { DivisionQuarantine, ReviewWorkspace } from '../../domain/models'
import { scopedDivisionOperations } from '../../domain/rules'
import { DivisionOperationalStatusBadge, DivisionQuarantineStatusBadge, QueryBoundary } from '../components/badges'
import { notRecorded, recordedLocationLabel, validatedRecordedDate } from '../components/format'
import { Fields, IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

type Surface = 'detail' | 'form' | 'assignment' | 'history'
const backToList = { to: divisionQuarantinePath, label: 'Back to Division Operational Quarantine' }
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value : notRecorded
const date = (value: unknown) => validatedRecordedDate(value)?.label ?? notRecorded

function assignmentStatus(value: string) {
  const status = Object.hasOwn(assignmentStatuses, value) ? assignmentStatuses[value as AssignmentStatus] : undefined
  return status ? <Badge tone={status.tone}>{status.label}</Badge> : notRecorded
}

function quarantineFields(record: DivisionQuarantine) {
  return [
    { label: 'Quarantine ID', value: record.id },
    { label: 'Estate', value: recordedLocationLabel(record.estate) },
    { label: 'Division', value: recordedLocationLabel(record.division) },
    { label: 'Quarantine status', value: <DivisionQuarantineStatusBadge status={record.status} /> },
  ]
}

function Unavailable({ assignment = false, back = backToList }: { assignment?: boolean; back?: typeof backToList }) {
  return <div className={styles.page}>
    <PageHeader title={assignment ? 'Quarantine Assignment Details' : 'Division Quarantine Details'} back={back} />
    <Card><EmptyState title={assignment ? 'Quarantine assignment unavailable' : 'Division quarantine unavailable'}
      message="This record could not be uniquely resolved in the preview workspace." /></Card>
  </div>
}

function ReleasePreview({ record, open, close }: { record: DivisionQuarantine; open: boolean; close: () => void }) {
  return <Modal open={open} title="Release this division?" description="Quarantine release execution is unavailable in this preview."
    onClose={close} footer={<><Button variant="secondary" onClick={close}>Cancel</Button>
      <Button variant="destructive" disabled type="button">Confirm Release (unavailable)</Button></>}>
    <div className={styles.quarantineContent}>
      <Fields items={quarantineFields(record)} />
      <TextAreaField label="Reason for Release" disabled hint="Release reason entry is unavailable until the release workflow is approved." />
      <p className={styles.note}>The recorded quarantine, division status and related assignments remain as recorded.</p>
    </div>
  </Modal>
}

function QuarantineDetails({ record, workspace }: { record: DivisionQuarantine; workspace: ReviewWorkspace }) {
  const [releaseOpen, setReleaseOpen] = useState(false)
  const active = record.status === 'Active'
  const current = scopedDivisionOperations(workspace).divisions.find((row) => row.id === record.division.id && row.estateId === record.estate.id)
  const diagnosis = recordedQuarantineDiagnosis(record)
  const related = relatedQuarantineAssignments(workspace, record, assignmentWorkspace)
  const formPath = quarantineAssignmentFormPath(record.id)
  const history = Array.isArray(record.history) ? record.history.filter((entry) => entry && typeof entry.id === 'string' && entry.id.trim()) : []
  return <div className={`${styles.page} ${styles.quarantineContent}`}>
    <PageHeader title={`Division Quarantine ${record.id}`} subtitle="Recorded operational quarantine details" back={backToList}
      actions={active && <>{formPath && <ButtonLink to={formPath}>Create Quarantine Assignment preview</ButtonLink>}
        <Button variant="secondary" onClick={() => setReleaseOpen(true)}>Preview Release Division</Button></>} />
    <Banner tone="info" title="Read-only quarantine preview">Assignment submission and release execution are unavailable.</Banner>
    <div className={styles.split}>
      <Card title="Division and quarantine"><Fields items={[...quarantineFields(record),
        { label: 'Current operational status', value: current ? <DivisionOperationalStatusBadge status={current.operationalStatus} /> : notRecorded },
        { label: 'Recorded quarantine policy', value: text(record.policy) },
        { label: 'Quarantine reason', value: text(record.reason) },
        { label: 'Initiated', value: date(record.initiatedAt) },
        { label: 'Initiated by', value: text(record.initiatedBy) },
      ]} />{record.policy === 'Restricted Operations' && <p className={styles.note}>Recorded policy: normal field activities are restricted. Only Supervisor-authorized assignments are allowed.</p>}</Card>
      <Card title="Linked records and diagnosis"><Fields items={[
        { label: 'Observation', value: text(record.observationId) }, { label: 'Case', value: text(record.caseId) },
        { label: 'Referral', value: text(record.referralId) }, { label: 'Confirmed disease', value: record.disease ? recordedLocationLabel(record.disease) : notRecorded },
        { label: 'Severity', value: text(record.severity) }, { label: 'Recommended action', value: text(diagnosis?.recommendedAction) },
        { label: 'Inspection focus', value: text(diagnosis?.inspectionFocus) }, { label: 'Monitoring window', value: text(diagnosis?.monitoringWindow) },
      ]} /></Card>
    </div>
    {record.status === 'Released' && <Card title="Recorded release"><Fields items={[
      { label: 'Released at', value: date(record.release?.at) }, { label: 'Released by', value: text(record.release?.by) },
      { label: 'Reason for release', value: text(record.release?.reason) },
    ]} /></Card>}
    <Card title="Related Quarantine Assignments" className={styles.operationalQuarantine}>
      <DataTable caption="Related Quarantine Assignments" rows={related} rowKey={({ summary }) => summary.id}
        empty={<EmptyState title="No related assignments available" message="Only uniquely recorded quarantine relationships are displayed." />}
        columns={[
          { id: 'id', header: 'Assignment', cell: ({ summary }) => <IdLink to={quarantineAssignmentDetailPath(record.id, summary.id)!}>{summary.id}</IdLink> },
          { id: 'title', header: 'Title', cell: ({ summary }) => text(summary.title) },
          { id: 'worker', header: 'Field worker', cell: ({ summary }) => summary.fieldWorker === null ? 'Not assigned' : text(summary.fieldWorker) },
          { id: 'status', header: 'Status', cell: ({ summary }) => assignmentStatus(summary.status) },
          { id: 'history', header: 'History', cell: ({ summary }) => <IdLink to={quarantineAssignmentHistoryPath(record.id, summary.id)!}>View history</IdLink> },
        ]} />
    </Card>
    <Card title="Quarantine history">
      {history.length ? <Timeline label="Quarantine history" items={history.map((entry, index) => ({ id: `${entry.id}-${index}`, title: text(entry.event), state: 'done', detail: [text(entry.by), date(entry.at), text(entry.note)].join(' · ') }))} />
        : <p>No quarantine history recorded.</p>}
    </Card>
    <ReleasePreview record={record} open={active && releaseOpen} close={() => setReleaseOpen(false)} />
  </div>
}

function QuarantineForm({ record }: { record: DivisionQuarantine }) {
  const pair = quarantinePair(record)
  const diagnosis = recordedQuarantineDiagnosis(record)
  const recordedOptions = assignmentDraftEditOptions([pair])
  const workers = recordedOptions.find((estate) => estate.value === pair.estateId)?.divisions
    .find((division) => division.value === pair.divisionId)?.workers ?? []
  const options: AssignmentDraftOptions = [{ value: pair.estateId, label: recordedLocationLabel(record.estate),
    divisions: [{ value: pair.divisionId, label: recordedLocationLabel(record.division), workers }] }]
  const back = { to: quarantineDetailPath(record.id)!, label: 'Back to Quarantine Details' }
  if (record.status !== 'Active') return <Unavailable assignment back={back} />
  return <div className={`${styles.page} ${styles.quarantineContent}`}>
    <PageHeader title="Quarantine Assignment Preview" back={back} subtitle="Inspection under recorded quarantine context" />
    <Banner tone="info" title="Temporary form preview">Operational submission, authorization, persistence and dispatch are unavailable. The recorded location is fixed.</Banner>
    <Card title="Quarantine context"><Fields items={quarantineFields(record)} /></Card>
    <AssignmentDraftForm key={record.id} options={options} returnPath={back.to}
      quarantine={{ ...pair, focus: diagnosis?.inspectionFocus, window: diagnosis?.monitoringWindow }} />
  </div>
}

function LinkedAssignment({ record, workspace, assignmentId, history }: { record: DivisionQuarantine; workspace: ReviewWorkspace; assignmentId?: string; history: boolean }) {
  const back = { to: quarantineDetailPath(record.id)!, label: 'Back to Quarantine Details' }
  const match = relatedQuarantineAssignments(workspace, record, assignmentWorkspace).find(({ summary }) => summary.id === assignmentId)
  if (!match) return <Unavailable assignment back={back} />
  const { summary, detail } = match
  const detailPath = quarantineAssignmentDetailPath(record.id, summary.id)!
  const historyPath = quarantineAssignmentHistoryPath(record.id, summary.id)!
  const context = <Card title="Related quarantine"><Fields items={quarantineFields(record)} /></Card>
  if (history) return <div className={`${styles.page} ${styles.quarantineContent}`}>
    <PageHeader title="Quarantine Assignment History" subtitle={summary.id} back={{ to: detailPath, label: 'Back to Assignment Details' }} actions={<ButtonLink variant="secondary" to={back.to}>Quarantine Details</ButtonLink>} />
    {context}<Card title="Recorded assignment status"><Fields items={[{ label: 'Assignment', value: summary.id }, { label: 'Status', value: assignmentStatus(summary.status) },
      { label: 'Completion', value: date(detail?.completedAt) }]} /></Card>
    <AssignmentActivity entries={detail?.activity} />
  </div>
  return <div className={`${styles.page} ${styles.quarantineContent}`}>
    {detail ? <AssignmentDetails fixture={{ ...assignmentWorkspace, assignments: [detail] }} assignmentId={detail.id} back={back}
      renderActions={() => <ButtonLink variant="secondary" to={historyPath}>View Assignment History</ButtonLink>} /> : <>
      <PageHeader title={`Quarantine Assignment ${summary.id}`} subtitle="Recorded relationship summary" back={back}
        actions={<ButtonLink variant="secondary" to={historyPath}>View Assignment History</ButtonLink>} />
      <Card title="Assignment details"><Fields items={[
        { label: 'Assignment ID', value: summary.id }, { label: 'Title', value: text(summary.title) }, { label: 'Status', value: assignmentStatus(summary.status) },
        { label: 'Field worker', value: summary.fieldWorker === null ? 'Not assigned' : text(summary.fieldWorker) }, { label: 'Assignment type', value: notRecorded }, { label: 'Instructions', value: notRecorded },
      ]} /></Card><AssignmentActivity />
    </>}
    {context}<Card title="Quarantine assignment information"><Fields items={[
      { label: 'Assignment objective', value: notRecorded }, { label: 'Inspection focus', value: notRecorded },
      { label: 'Monitoring window', value: notRecorded }, { label: 'Evidence references', value: notRecorded },
    ]} /><p className={styles.note}>Only information recorded for this assignment is available. Quarantine diagnosis guidance does not establish the assignment's recorded objective.</p></Card>
  </div>
}

export function OperationalQuarantineDetailsPage({ surface = 'detail' }: { surface?: Surface }) {
  const { quarantineId, assignmentId } = useParams()
  const { pathname } = useLocation()
  const query = useReviewWorkspace()
  return <QueryBoundary query={query} label="operational quarantine details">{(workspace) => {
    const record = resolveOperationalQuarantine(workspace, quarantineId)
    if (!record) return <Unavailable />
    const expected = surface === 'detail' ? quarantineDetailPath(record.id) : surface === 'form' ? quarantineAssignmentFormPath(record.id)
      : assignmentId && (surface === 'history' ? quarantineAssignmentHistoryPath(record.id, assignmentId) : quarantineAssignmentDetailPath(record.id, assignmentId))
    if (pathname !== expected) return <Unavailable />
    if (surface === 'form') return <QuarantineForm record={record} />
    if (surface === 'detail') return <QuarantineDetails key={record.id} record={record} workspace={workspace} />
    return <LinkedAssignment record={record} workspace={workspace} assignmentId={assignmentId} history={surface === 'history'} />
  }}</QueryBoundary>
}
