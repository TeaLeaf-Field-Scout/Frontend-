import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import {
  Badge,
  Banner,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  DataTable,
  DescriptionList,
  EmptyState,
  Modal,
  PageHeader,
  SearchInput,
  SelectField,
  TextAreaField,
  TextField,
  Timeline,
} from '@/shared/components'
import { useSafeToast } from '../components/useSafeToast'
import { assignmentDetailPath } from '../../assignment/dev/assignmentPreviewPaths'
import { assignmentWorkspace } from '../../assignment/dev/assignmentPreviewWorkspace'
import { relatedQuarantineAssignments } from '../../dev/quarantineReadModel'
import { assignmentDisplayId, assignmentStatuses, type AssignmentStatus } from '../../assignment/presentation/assignmentListModel'
import {
  divisionQuarantineLinkPath,
  divisionQuarantinePath,
  observationLinkPath,
  reviewPreviewPaths,
} from '../../dev/reviewPreviewPaths'
import {
  OPERATIONAL_STATUS_LABEL,
  type DivisionOperationalStatus,
  type DivisionQuarantine,
  type QuarantineAssignmentInput,
  type QuarantineAssignmentOptions,
  type ReviewWorkspace,
} from '../../domain/models'
import { quarantineAssignmentErrors, scopedDivisionOperations, scopedReferrals } from '../../domain/rules'
import { QueryBoundary } from '../components/badges'
import { errorText, formatDateTime, linkedCaseId, notRecorded, validatedRecordedDate } from '../components/format'
import { FieldError, Fields, IdLink } from '../components/parts'
import styles from '../components/review.module.css'
import { useQuarantineAssignmentOptions, useReviewActions, useReviewWorkspace } from '../services/queries'

const POLICY_TEXT = 'Normal field activities are restricted. Only Supervisor-authorised assignments are allowed.'
const SEVERITY_TONE = { Low: 'neutral', Moderate: 'warning', High: 'danger', Critical: 'danger' } as const

const INSPECTION_OBSERVATION_SECTIONS = [
  { section: 'Observation details', fields: 'Observation date and time' },
  { section: 'Location', fields: 'Division, GPS coordinates and location accuracy' },
  { section: 'Disease and symptoms', fields: 'Suspected disease and observed symptoms' },
  { section: 'Severity', fields: 'Severity level' },
  { section: 'Leaf details', fields: 'Lesion colour and other observations' },
  { section: 'Evidence', fields: 'Tea leaf photographs' },
  { section: 'Additional details', fields: 'Observation notes' },
] as const

function textOrNotRecorded(value: string | null | undefined) {
  return value && value.trim() ? value : notRecorded
}

function DivisionStatusBadge({ status }: { status: DivisionOperationalStatus }) {
  return Object.hasOwn(OPERATIONAL_STATUS_LABEL, status)
    ? <Badge tone={status === 'restricted' ? 'danger' : 'success'}>{OPERATIONAL_STATUS_LABEL[status]}</Badge>
    : <>{notRecorded}</>
}

function SeverityBadge({ severity }: { severity: string | null }) {
  if (!severity) return <>{notRecorded}</>
  return <Badge tone={SEVERITY_TONE[severity as keyof typeof SEVERITY_TONE] ?? 'neutral'}>{severity}</Badge>
}

function assignmentStatusBadge(status: string) {
  if (Object.hasOwn(assignmentStatuses, status)) {
    const meta = assignmentStatuses[status as AssignmentStatus]
    return <Badge tone={meta.tone}>{meta.label}</Badge>
  }
  return <Badge tone="info">{status}</Badge>
}

/** Form page: Quarantine a Division (`/dev/reviews/division-quarantine/new`). */
export function DivisionQuarantineFormPage() {
  const query = useReviewWorkspace()
  return (
    <QueryBoundary query={query} label="quarantine form">
      {(workspace) => <QuarantineForm workspace={workspace} />}
    </QueryBoundary>
  )
}

function QuarantineForm({ workspace }: { workspace: ReviewWorkspace }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useSafeToast()
  const actions = useReviewActions()
  const [idempotencyKey] = useState(newIdempotencyKey)

  const { divisions: scopedDivisions, records: scopedRecords } = scopedDivisionOperations(workspace)
  const requestedDivisionId = params.get('division')
  const requestedEstateId = params.get('estate')
  const preset = scopedDivisions.find(
    (item) => item.id === requestedDivisionId && (!requestedEstateId || item.estateId === requestedEstateId),
  )

  const [estateId, setEstateId] = useState(
    preset?.estateId ?? (requestedEstateId && workspace.estates.some((e) => e.id === requestedEstateId)
      ? requestedEstateId
      : workspace.estates.length === 1 ? workspace.estates[0].id : ''),
  )
  const [divisionId, setDivisionId] = useState(preset?.id ?? '')
  const [observationId, setObservationId] = useState('')
  const [reason, setReason] = useState('')
  const [reasonEdited, setReasonEdited] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string | null>(null)

  const estate = workspace.estates.find((item) => item.id === estateId)
  const divisions = scopedDivisions.filter((item) => item.estateId === estateId)
  const division = divisions.find((item) => item.id === divisionId)

  const referrals = scopedReferrals(workspace).filter(
    (item) => item.observation.estate.id === estateId && item.observation.division.id === divisionId && item.diagnosis !== null,
  )
  const referral = referrals.find((item) => item.observation.id === observationId)
  const existing = scopedRecords.find(
    (item) => item.estate.id === estateId && item.division.id === divisionId && item.status === 'Active',
  )
  const disease = referral?.diagnosis ? `${referral.diagnosis.disease.name} (${referral.diagnosis.disease.id})` : null

  const clear = (...keys: string[]) =>
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))))

  function chooseObservation(id: string) {
    setObservationId(id)
    clear('observation', 'reason')
    const found = referrals.find((item) => item.observation.id === id)
    if (found?.diagnosis && !reasonEdited) {
      const caseRef = linkedCaseId(found) ?? found.id
      setReason(`Confirmed ${found.diagnosis.disease.name}${found.diagnosis.severity ? `, ${found.diagnosis.severity} severity` : ''} (${caseRef})`)
    }
  }

  async function confirm() {
    setFailure(null)
    const found: Record<string, string> = {}
    if (!estateId) found.estate = 'Select an estate'
    if (!divisionId) found.division = 'Select a division'
    if (divisionId && !referral) found.observation = 'Select the linked observation that has a recorded expert diagnosis'
    if (!reason.trim()) found.reason = 'Enter the quarantine reason'
    setErrors(found)
    if (Object.keys(found).length > 0 || !referral || existing) return

    try {
      const result = await actions.quarantine.mutateAsync({
        id: referral.observation.id,
        input: { reason },
        meta: { expectedVersion: 0, idempotencyKey },
      })
      const createdId = result.divisionQuarantine?.id
      toast.show({
        tone: 'success',
        title: `${division?.name ?? 'Division'} quarantined`,
        message: `Restricted Operations applies. Quarantine ${createdId ?? ''} was created.`,
      })
      navigate(createdId ? reviewPreviewPaths.divisionQuarantine(createdId) : divisionQuarantinePath)
    } catch (error) {
      setFailure(errorText(error))
    }
  }

  const existingLink = existing ? divisionQuarantineLinkPath(existing.id) : undefined

  return (
    <div className={styles.page}>
      <PageHeader
        back={{ to: divisionQuarantinePath, label: 'Back to Division Operational Quarantine' }}
        title="Quarantine a Division"
        subtitle="Restricted Operations applies once you confirm. Nothing is assigned or released from this page."
      />
      {failure && (
        <Banner tone="error" title="The quarantine was not created">
          {failure} Your entries are kept; you can try again.
        </Banner>
      )}
      {existing && (
        <Banner tone="warning" title={`${existing.division.name} (${existing.division.id}) is already under Restricted Operations`}>
          It has an active quarantine, {existingLink ? <IdLink to={existingLink}>{existing.id}</IdLink> : existing.id}, so a second one cannot be created. Open it to see its details and assignments, or choose another division.
        </Banner>
      )}
      <Card title="A. Division details">
        <div className={styles.form}>
          <SelectField
            label="Estate"
            required
            placeholder="Select an estate"
            options={workspace.estates.map((item) => ({ value: item.id, label: `${item.name} (${item.id})` }))}
            value={estateId}
            error={errors.estate}
            onChange={(event) => {
              setEstateId(event.target.value)
              setDivisionId('')
              setObservationId('')
              clear('estate', 'division', 'observation')
            }}
          />
          <SelectField
            label="Division"
            required
            placeholder={estateId ? 'Select a division' : 'Select an estate first'}
            disabled={!estateId}
            options={divisions.map((item) => ({
              value: item.id,
              label: `${item.name} (${item.id}) · ${OPERATIONAL_STATUS_LABEL[item.operationalStatus] ?? item.operationalStatus}`,
            }))}
            value={divisionId}
            error={errors.division}
            onChange={(event) => {
              setDivisionId(event.target.value)
              setObservationId('')
              clear('division', 'observation')
            }}
          />
        </div>
      </Card>
      <Card title="B. Quarantine information">
        <div className={styles.form}>
          <SelectField
            label="Linked observation"
            required
            placeholder={
              divisionId
                ? referrals.length > 0
                  ? 'Select an observation with an expert diagnosis'
                  : 'No observation with an expert diagnosis'
                : 'Select a division first'
            }
            disabled={!divisionId || referrals.length === 0}
            options={referrals.map((item) => ({
              value: item.observation.id,
              label: `${item.observation.id} · ${item.diagnosis?.disease.name ?? ''} · ${linkedCaseId(item) ?? item.id}`,
            }))}
            value={observationId}
            error={errors.observation}
            hint={
              divisionId && referrals.length === 0
                ? 'The disease must be confirmed by an expert first. Only observations with a recorded expert diagnosis can initiate Division Operational Quarantine.'
                : undefined
            }
            onChange={(event) => chooseObservation(event.target.value)}
          />
          <Fields
            items={[
              { label: 'Confirmed disease', value: disease ?? 'Taken from the linked expert diagnosis' },
              { label: 'Severity', value: referral ? (referral.diagnosis?.severity ?? notRecorded) : 'Taken from the linked expert diagnosis' },
              { label: 'Linked case', value: referral ? (linkedCaseId(referral) ?? 'Not linked') : 'Taken from the linked observation' },
            ]}
          />
          <TextAreaField
            label="Quarantine reason"
            required
            rows={3}
            value={reason}
            error={errors.reason}
            onChange={(event) => {
              setReason(event.target.value)
              setReasonEdited(true)
              clear('reason')
            }}
          />
        </div>
      </Card>
      <Card title="C. Policy">
        <p>
          <Badge tone="danger">Restricted Operations</Badge>
        </p>
        <p className={styles.note}>{POLICY_TEXT}</p>
      </Card>
      <Card title="D. Confirmation">
        <Fields
          items={[
            { label: 'Estate', value: estate ? `${estate.name} (${estate.id})` : 'Not selected' },
            { label: 'Division', value: division ? `${division.name} (${division.id})` : 'Not selected' },
            { label: 'Confirmed disease', value: disease ?? 'Not selected' },
            { label: 'Severity', value: referral ? (referral.diagnosis?.severity ?? notRecorded) : 'Not selected' },
            { label: 'Linked observation / case', value: referral ? `${referral.observation.id} / ${linkedCaseId(referral) ?? 'Not linked'}` : 'Not selected' },
            { label: 'Reason', value: reason.trim() || 'Not entered' },
            { label: 'Policy', value: `Restricted Operations. ${POLICY_TEXT}` },
          ]}
        />
        <div className={styles.decisionButtons}>
          <Button
            variant="destructive"
            icon="flag"
            loading={actions.quarantine.isPending}
            disabled={Boolean(existing)}
            onClick={() => void confirm()}
          >
            Confirm Quarantine
          </Button>
          <ButtonLink variant="secondary" to={divisionQuarantinePath}>
            Cancel
          </ButtonLink>
        </div>
      </Card>
    </div>
  )
}

/** Detail page: Division Quarantine Record (`/dev/reviews/division-quarantine/:quarantineId`). */
export function DivisionQuarantineDetailPage() {
  const { quarantineId = '' } = useParams()
  const query = useReviewWorkspace()
  return (
    <QueryBoundary query={query} label="division quarantine">
      {(workspace) => {
        const { divisions, records } = scopedDivisionOperations(workspace)
        const item = divisionQuarantineLinkPath(quarantineId)
          ? records.find((row) => row.id === quarantineId)
          : undefined
        if (!item) {
          return (
            <div className={styles.page}>
              <PageHeader
                title="Division Quarantine Details"
                back={{ to: divisionQuarantinePath, label: 'Back to Division Operational Quarantine' }}
              />
              <EmptyState
                title="Division quarantine unavailable"
                message={`${quarantineId || 'This record'} does not exist or is outside your estate scope.`}
                icon="info"
                action={
                  <ButtonLink variant="secondary" to={divisionQuarantinePath}>
                    Back to Division Operational Quarantine
                  </ButtonLink>
                }
              />
            </div>
          )
        }
        const currentDivision = divisions.find((d) => d.id === item.division.id && d.estateId === item.estate.id)
        return <QuarantineDetailView key={item.id} item={item} workspace={workspace} currentOperationalStatus={currentDivision?.operationalStatus ?? item.operationalStatus} />
      }}
    </QueryBoundary>
  )
}

function QuarantineDetailView({
  item,
  workspace,
  currentOperationalStatus,
}: {
  item: DivisionQuarantine
  workspace: ReviewWorkspace
  currentOperationalStatus: DivisionOperationalStatus
}) {
  const d = item.diagnosis
  const active = item.status === 'Active'
  const toast = useSafeToast()
  const actions = useReviewActions()
  const [releasing, setReleasing] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)

  async function release() {
    if (!reason.trim()) {
      setReasonError('Enter the reason for release')
      return
    }
    setFailure(null)
    try {
      await actions.release.mutateAsync({
        id: item.id,
        input: { reason },
        meta: { expectedVersion: 0, idempotencyKey },
      })
      setReleasing(false)
      setReason('')
      toast.show({
        tone: 'success',
        title: `${item.division.name} released`,
        message: `Quarantine ${item.id} is released. The division is back to Normal Operations.`,
      })
    } catch (error) {
      setFailure(errorText(error))
    }
  }

  const obsPath = observationLinkPath(item.observationId)

  return (
    <div className={styles.page}>
      <PageHeader
        back={{ to: divisionQuarantinePath, label: 'Back to Division Operational Quarantine' }}
        title={`Division Quarantine ${item.id}`}
        subtitle={`${item.estate.name} · ${item.division.name} (${item.division.id})`}
        actions={
          <>
            {item.referralId && (
              <ButtonLink variant="secondary" icon="eye" to={reviewPreviewPaths.expertDiagnosis(item.referralId)}>
                View Expert Diagnosis
              </ButtonLink>
            )}
            {active && (
              <>
                <ButtonLink icon="plus" to={reviewPreviewPaths.quarantineAssignmentNew(item.id)}>
                  Create Quarantine Assignment
                </ButtonLink>
                <Button
                  variant="destructive"
                  icon="check"
                  onClick={() => {
                    setReason('')
                    setReasonError(null)
                    setFailure(null)
                    setIdempotencyKey(newIdempotencyKey())
                    setReleasing(true)
                  }}
                >
                  Release Division
                </Button>
              </>
            )}
          </>
        }
      />
      {active ? (
        <Banner tone="warning" title={`${item.division.name} (${item.division.id}) · ${OPERATIONAL_STATUS_LABEL[currentOperationalStatus] ?? currentOperationalStatus}`}>
          Normal field activities are restricted; only Supervisor-authorised assignments are allowed. Normal assignments for this division are blocked; use Create Quarantine Assignment.
        </Banner>
      ) : (
        <Banner tone="success" title={`${item.division.name} (${item.division.id}) · ${OPERATIONAL_STATUS_LABEL[currentOperationalStatus] ?? currentOperationalStatus}`}>
          This quarantine was released{item.release ? ` on ${validatedRecordedDate(item.release.at)?.label ?? item.release.at} by ${item.release.by}` : ''}. The record, its diagnosis and its history are kept.
        </Banner>
      )}
      <div className={styles.split}>
        <Card title="Division">
          <Fields
            items={[
              { label: 'Estate', value: `${item.estate.name} (${item.estate.id})` },
              { label: 'Division', value: `${item.division.name} (${item.division.id})` },
              { label: 'Operational status', value: <DivisionStatusBadge status={currentOperationalStatus} /> },
            ]}
          />
        </Card>
        <Card title="Quarantine">
          <Fields
            items={[
              { label: 'Quarantine ID', value: item.id },
              { label: 'Quarantine status', value: <Badge tone={active ? 'danger' : 'success'}>{item.status}</Badge> },
              { label: 'Confirmed disease', value: item.disease ? `${item.disease.name} (${item.disease.id})` : notRecorded },
              { label: 'Severity', value: <SeverityBadge severity={item.severity} /> },
              { label: 'Linked observation', value: obsPath ? <IdLink to={obsPath}>{item.observationId}</IdLink> : item.observationId },
              { label: 'Linked case', value: item.caseId ?? 'Not linked' },
              { label: 'Policy', value: item.policy },
              { label: 'Initiated by', value: textOrNotRecorded(item.initiatedBy) },
              { label: 'Initiated', value: validatedRecordedDate(item.initiatedAt)?.label ?? notRecorded },
              { label: 'Reason', value: textOrNotRecorded(item.reason) },
            ]}
          />
        </Card>
      </div>
      {item.release && (
        <Card title="Release">
          <Fields
            items={[
              { label: 'Release status', value: <Badge tone="success">Released</Badge> },
              { label: 'Released', value: validatedRecordedDate(item.release.at)?.label ?? notRecorded },
              { label: 'Released by', value: textOrNotRecorded(item.release.by) },
              { label: 'Reason for release', value: textOrNotRecorded(item.release.reason) },
            ]}
          />
        </Card>
      )}
      <Card title={`Related Quarantine Assignments (${relatedQuarantineAssignments(workspace, item, assignmentWorkspace).filter(({ summary }) => summary.status !== 'cancelled').length})`}>
        <DataTable<DivisionQuarantine['assignments'][number]>
          caption="Quarantine assignments"
          rows={relatedQuarantineAssignments(workspace, item, assignmentWorkspace).map(({ summary }) => summary).filter((a) => a.status !== 'cancelled')}
          rowKey={(row) => row.id}
          empty={<EmptyState title="No Quarantine Assignments yet" message="Use Create Quarantine Assignment above; nothing is assigned automatically." icon="clip" />}
          columns={[
            {
              id: 'id',
              header: 'Assignment',
              cell: (row) => {
                const detailPath = assignmentDetailPath(row.id)
                const label = assignmentDisplayId(row.id)
                return detailPath ? <IdLink to={detailPath}>{label}</IdLink> : label
              },
            },
            { id: 'title', header: 'Title', cell: (row) => row.title },
            { id: 'worker', header: 'Field Worker', cell: (row) => row.fieldWorker ?? 'Not assigned' },
            { id: 'status', header: 'Status', cell: (row) => assignmentStatusBadge(row.status) },
          ]}
        />
      </Card>
      <Card title="Quarantine history">
        {item.history.length > 0 ? (
          <Timeline
            label="Quarantine history"
            items={item.history.map((entry) => ({
              id: entry.id,
              title: entry.event,
              state: 'done' as const,
              detail: [entry.by, validatedRecordedDate(entry.at)?.label ?? formatDateTime(entry.at), entry.note].filter(Boolean).join(' · '),
            }))}
          />
        ) : (
          <p className={styles.muted}>No quarantine history recorded.</p>
        )}
      </Card>
      <Card title="Linked records">
        <Fields
          items={[
            { label: 'Observation', value: obsPath ? <IdLink to={obsPath}>{item.observationId}</IdLink> : item.observationId },
            { label: 'Case', value: item.caseId ?? 'Not linked' },
            { label: 'Referral', value: item.referralId ?? 'Not linked' },
          ]}
        />
      </Card>
      <Card title="Expert diagnosis">
        {d ? (
          <Fields
            items={[
              { label: 'Confirmed disease', value: `${d.disease.name} (${d.disease.id})` },
              { label: 'Severity', value: <SeverityBadge severity={d.severity} /> },
              { label: 'Catalog version used', value: d.catalogVersion ?? notRecorded },
              { label: 'Expert', value: textOrNotRecorded(d.expert) },
              { label: 'Diagnosed', value: validatedRecordedDate(d.diagnosedAt)?.label ?? notRecorded },
              { label: 'Case status', value: d.caseStatus },
              { label: 'Symptoms confirmed', value: textOrNotRecorded(d.symptomsConfirmed) },
              { label: 'Clinical findings', value: textOrNotRecorded(d.clinicalFindings) },
              { label: 'Reasoning', value: textOrNotRecorded(d.reasoning) },
              { label: 'Recommended action', value: textOrNotRecorded(d.recommendedAction) },
              { label: 'Follow-up description', value: textOrNotRecorded(d.followUpDescription) },
              { label: 'Monitoring window', value: textOrNotRecorded(d.monitoringWindow) },
              { label: 'Inspection focus', value: textOrNotRecorded(d.inspectionFocus) },
            ]}
          />
        ) : (
          <p className={styles.note}>The linked diagnosis is unavailable.</p>
        )}
      </Card>
      <Modal
        open={releasing}
        title="Release this division?"
        onClose={() => setReleasing(false)}
        dismissible={!actions.release.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReleasing(false)} disabled={actions.release.isPending}>
              Cancel
            </Button>
            <Button variant="destructive" loading={actions.release.isPending} onClick={() => void release()}>
              Confirm Release
            </Button>
          </>
        }
      >
        <Fields
          items={[
            { label: 'Division', value: `${item.division.name} (${item.division.id})` },
            { label: 'Quarantine ID', value: item.id },
          ]}
        />
        <p>The division returns to Normal Operations. The quarantine record, its history and any assignments are kept; nothing is assigned automatically.</p>
        {failure && <Banner tone="error">{failure}</Banner>}
        <TextAreaField
          label="Reason for Release"
          required
          rows={3}
          value={reason}
          error={reasonError ?? undefined}
          onChange={(event) => {
            setReason(event.target.value)
            setReasonError(null)
          }}
        />
      </Modal>
    </div>
  )
}

/** Create Quarantine Assignment (`/dev/reviews/division-quarantine/:quarantineId/assignments/new`). */
export function QuarantineAssignmentCreatePage() {
  const { quarantineId = '' } = useParams()
  const query = useQuarantineAssignmentOptions(quarantineId)
  return (
    <QueryBoundary query={query} label="quarantine assignment form">
      {(data) => {
        const backPath = reviewPreviewPaths.divisionQuarantine(data.quarantine.id)
        if (data.quarantine.status !== 'Active') {
          return (
            <div className={styles.page}>
              <PageHeader
                title="Create Quarantine Assignment"
                back={{ to: backPath, label: 'Back to Division Quarantine' }}
              />
              <EmptyState
                title="Quarantine is no longer active"
                message={`${data.quarantine.id} has been released. Quarantine Assignments can only be created for an actively quarantined division.`}
                icon="info"
                action={
                  <ButtonLink variant="secondary" to={backPath}>
                    Back to Division Quarantine
                  </ButtonLink>
                }
              />
            </div>
          )
        }
        return <QuarantineAssignmentForm key={data.quarantine.id} data={data} />
      }}
    </QueryBoundary>
  )
}

export function QuarantineAssignmentEditForm({
  data,
  assignment,
  returnPath,
}: {
  data: QuarantineAssignmentOptions
  assignment: import('../../domain/models').CreatedQuarantineAssignment
  returnPath: string
}) {
  return <QuarantineAssignmentForm data={data} existingAssignment={assignment} returnPathOverride={returnPath} />
}

function QuarantineAssignmentForm({
  data,
  existingAssignment,
  returnPathOverride,
}: {
  data: QuarantineAssignmentOptions
  existingAssignment?: import('../../domain/models').CreatedQuarantineAssignment
  returnPathOverride?: string
}) {
  const { quarantine: q } = data
  const editing = Boolean(existingAssignment)
  const workers = data.workers.map((worker) =>
    existingAssignment && worker.activeAssignment?.id === existingAssignment.id
      ? { ...worker, activeAssignment: null }
      : worker,
  )
  const navigate = useNavigate()
  const toast = useSafeToast()
  const actions = useReviewActions()
  const [idempotencyKey] = useState(newIdempotencyKey)

  const planText = q.diagnosis
    ? [q.diagnosis.recommendedAction, q.diagnosis.followUpDescription && `Follow-up plan: ${q.diagnosis.followUpDescription}`]
        .filter(Boolean)
        .join('\n\n')
    : ''

  const available = workers.filter((worker) => worker.activeAssignment === null)
  const [workerIds, setWorkerIds] = useState<string[]>(() => {
    if (existingAssignment) {
      return existingAssignment.worker ? [existingAssignment.worker.id] : []
    }
    return available[0] ? [available[0].id] : []
  })
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState(
    existingAssignment?.title ?? `Quarantine inspection · ${q.id} · ${q.division.name}`,
  )
  const [objective, setObjective] = useState(
    existingAssignment?.objective ??
      `Inspect and monitor ${q.division.name} under Restricted Operations for ${q.disease?.name ?? 'the confirmed disease'}${q.severity ? ` (${q.severity} severity)` : ''}`,
  )
  const [inspectionFocus, setInspectionFocus] = useState(
    existingAssignment?.inspectionFocus ?? q.diagnosis?.inspectionFocus ?? '',
  )
  const [monitoringWindow, setMonitoringWindow] = useState(
    existingAssignment?.monitoringWindow ?? q.diagnosis?.monitoringWindow ?? '',
  )
  const [instructions, setInstructions] = useState(
    existingAssignment?.instructions ??
      (planText || `Inspect ${q.division.name} under ${q.id} Restricted Operations and submit observation photographs and notes.`),
  )
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>(existingAssignment?.priority ?? 'High')
  const [dueDate, setDueDate] = useState(existingAssignment?.dueDate ?? '2026-10-28')
  const [authorised, setAuthorised] = useState(existingAssignment ? Boolean(existingAssignment.authorisedBy) : false)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reviewing, setReviewing] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const backPath = returnPathOverride ?? reviewPreviewPaths.divisionQuarantine(q.id)
  const pending = actions.createQuarantineAssignments.isPending || actions.updateQuarantineAssignment.isPending
  const term = search.trim().toLowerCase()
  const listed = workers.filter((w) => !term || `${w.fullName} ${w.id}`.toLowerCase().includes(term))
  const selected = workerIds.map((id) => workers.find((w) => w.id === id)!).filter(Boolean)
  const busySelected = selected.filter((w) => w.activeAssignment !== null)

  const toggleWorker = (id: string, checked: boolean) => {
    setWorkerIds((current) => {
      if (editing) {
        return checked ? [id] : []
      }
      return checked ? [...current, id] : current.filter((item) => item !== id)
    })
    setErrors((current) => {
      const next = { ...current }
      delete next.fieldWorkerIds
      return next
    })
  }

  function buildInput(status: 'draft' | 'assigned'): QuarantineAssignmentInput {
    return {
      quarantineId: q.id,
      estateId: q.estate.id,
      divisionId: q.division.id,
      fieldWorkerIds: workerIds,
      title,
      instructions,
      objective,
      inspectionFocus,
      monitoringWindow,
      priority,
      dueDate,
      status,
      authorised,
    }
  }

  function validate(status: 'draft' | 'assigned'): boolean {
    const problems = quarantineAssignmentErrors(buildInput(status))
    if (status === 'assigned' && busySelected.length > 0) {
      problems.fieldWorkerIds = `${busySelected.map((w) => w.fullName).join(', ')} already ${busySelected.length === 1 ? 'has' : 'have'} an active assignment. Remove them to continue.`
    }
    setErrors(problems)
    return Object.keys(problems).length === 0
  }

  async function submit(status: 'draft' | 'assigned') {
    setFailure(null)
    try {
      if (existingAssignment) {
        await actions.updateQuarantineAssignment.mutateAsync({
          id: existingAssignment.id,
          input: {
            fieldWorkerId: workerIds[0] ?? null,
            title,
            instructions,
            objective,
            inspectionFocus,
            monitoringWindow,
            priority,
            dueDate,
            status,
            authorised,
            reason,
          },
          meta: { expectedVersion: existingAssignment.version, idempotencyKey },
        })
        setReviewing(false)
        toast.show({
          tone: 'success',
          title: status === 'draft' ? 'Quarantine draft updated' : 'Quarantine assignment updated',
          message: existingAssignment.id,
        })
        navigate(backPath)
        return
      }

      const created = await actions.createQuarantineAssignments.mutateAsync({
        input: buildInput(status),
        meta: { expectedVersion: 0, idempotencyKey },
      })
      setReviewing(false)
      const ids = created.map((item) => item.id).join(', ')
      toast.show({
        tone: 'success',
        title:
          status === 'draft'
            ? created.length === 1 ? 'Quarantine draft saved' : `${created.length} quarantine drafts saved`
            : created.length === 1 ? 'Quarantine assignment assigned' : `Quarantine assignment assigned to ${created.length} Field Workers`,
        message: ids,
      })
      navigate(backPath)
    } catch (error) {
      const message = errorText(error)
      setFailure(message)
      toast.show({ tone: 'error', title: editing ? 'Changes not saved' : 'Assignment not created', message })
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        back={{ to: backPath, label: editing ? 'Back to Assignment Details' : 'Back to Division Quarantine' }}
        title={editing ? 'Edit Assignment' : 'Create Quarantine Assignment'}
        subtitle={`${existingAssignment ? `${existingAssignment.id} · ` : ''}${q.id} · ${q.division.name} (${q.division.id}) · Restricted Operations`}
        actions={<ButtonLink variant="secondary" to={backPath}>Cancel</ButtonLink>}
      />
      {failure && <Banner tone="error">{failure}</Banner>}
      <Banner tone="info" title={`Quarantine Assignment · ${q.id}`}>
        This assignment works under the Restricted Operations quarantine of {q.division.name}.{' '}
        <strong>Supervisor authorisation is required:</strong> tick the authorisation box and click {editing ? 'Save changes' : 'Review & assign'}.
      </Banner>
      <div className={styles.split}>
        <Card title="1 · Quarantine assignment details">
          <form
            className={styles.form}
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (editing) {
                const targetStatus = existingAssignment?.status === 'assigned' ? 'assigned' : 'draft'
                if (validate(targetStatus)) void submit(targetStatus)
              } else if (validate('assigned')) {
                setReviewing(true)
              }
            }}
          >
            <DescriptionList
              items={[
                { label: 'Assignment type', value: 'Quarantine Assignment' },
                { label: 'Quarantine assignment ID', value: existingAssignment ? existingAssignment.id : 'Generated on save' },
              ]}
            />
            <TextField
              label="Quarantine assignment title"
              required
              value={title}
              error={errors.title}
              onChange={(event) => {
                setTitle(event.target.value)
                setErrors((c) => ({ ...c, title: '' }))
              }}
            />
            <h3 className={styles.subheading}>2 · Location</h3>
            <SelectField
              label="Estate"
              options={[{ value: q.estate.id, label: `${q.estate.id} · ${q.estate.name}` }]}
              value={q.estate.id}
              disabled
            />
            <SelectField
              label="Division"
              options={[{ value: q.division.id, label: `${q.division.id} · ${q.division.name} · Restricted Operations` }]}
              value={q.division.id}
              disabled
            />

            <fieldset className={styles.fieldset} aria-describedby={errors.fieldWorkerIds ? 'qa-workers-error' : undefined}>
              <legend>3 · {editing ? 'Field Worker' : 'Field Workers'}</legend>
              <div className={styles.chipsInline}>
                <Badge tone={selected.length > 0 ? 'success' : 'neutral'}>{selected.length} selected</Badge>
                {!editing && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={available.length === 0 || available.every((w) => workerIds.includes(w.id))}
                    onClick={() => {
                      setWorkerIds(available.map((w) => w.id))
                      setErrors((c) => ({ ...c, fieldWorkerIds: '' }))
                    }}
                  >
                    Select all available
                  </Button>
                )}
                <Button type="button" variant="ghost" disabled={selected.length === 0} onClick={() => setWorkerIds([])}>
                  Clear
                </Button>
              </div>
              {workers.length > 3 && (
                <SearchInput
                  label="Search Field Workers"
                  placeholder="Search by name or ID"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              )}
              {workers.length === 0 ? (
                <p className={styles.muted}>No Field Workers have scope on {q.division.id}.</p>
              ) : (
                <div role="group" aria-label={`Field Workers in ${q.division.id}`} className={styles.form}>
                  {listed.map((worker) => {
                    const active = worker.activeAssignment
                    return (
                      <Checkbox
                        key={worker.id}
                        label={`${worker.fullName} · ${worker.id}`}
                        description={
                          active
                            ? `Active assignment: ${active.id} · ${active.status} · ${active.title}`
                            : undefined
                        }
                        checked={workerIds.includes(worker.id)}
                        disabled={Boolean(active) && !workerIds.includes(worker.id)}
                        onChange={(event) => toggleWorker(worker.id, event.target.checked)}
                      />
                    )
                  })}
                </div>
              )}
              {workers.some((w) => w.activeAssignment !== null) && (
                <Banner tone="warning">Workers with an Assigned or In progress assignment cannot receive another assignment.</Banner>
              )}
              <FieldError id="qa-workers-error" message={errors.fieldWorkerIds || undefined} />
            </fieldset>

            <h3 className={styles.subheading}>4 · Inspection instructions</h3>
            <TextAreaField
              label="Assignment objective"
              required
              rows={3}
              value={objective}
              error={errors.objective || undefined}
              onChange={(event) => {
                setObjective(event.target.value)
                setErrors((c) => ({ ...c, objective: '' }))
              }}
            />
            <TextField
              label="Inspection focus"
              required
              value={inspectionFocus}
              error={errors.inspectionFocus || undefined}
              onChange={(event) => {
                setInspectionFocus(event.target.value)
                setErrors((c) => ({ ...c, inspectionFocus: '' }))
              }}
            />
            <TextField
              label="Monitoring window"
              required
              value={monitoringWindow}
              error={errors.monitoringWindow || undefined}
              onChange={(event) => {
                setMonitoringWindow(event.target.value)
                setErrors((c) => ({ ...c, monitoringWindow: '' }))
              }}
            />
            <TextAreaField
              label="Supervisor instructions"
              required
              rows={4}
              value={instructions}
              error={errors.instructions || undefined}
              onChange={(event) => {
                setInstructions(event.target.value)
                setErrors((c) => ({ ...c, instructions: '' }))
              }}
            />
            <div className={styles.split}>
              <SelectField
                label="Priority"
                required
                options={['Low', 'Medium', 'High'].map((value) => ({ value, label: value }))}
                value={priority}
                error={errors.priority || undefined}
                onChange={(event) => setPriority(event.target.value as 'Low' | 'Medium' | 'High')}
              />
              <TextField
                label="Due date"
                type="date"
                required
                value={dueDate}
                error={errors.dueDate || undefined}
                onChange={(event) => {
                  setDueDate(event.target.value)
                  setErrors((c) => ({ ...c, dueDate: '' }))
                }}
              />
            </div>

            <h3 className={styles.subheading}>5 · Observation form</h3>
            <DataTable
              caption="Observation form completed by the Field Worker"
              rows={[...INSPECTION_OBSERVATION_SECTIONS]}
              rowKey={(row) => row.section}
              columns={[
                { id: 'section', header: 'Section', cell: (row) => row.section },
                { id: 'fields', header: 'Captured by the Field Worker', cell: (row) => row.fields },
              ]}
            />

            {editing && (
              <TextField
                label="Reason for change (optional)"
                placeholder="Record a short note for the assignment history"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}

            <Checkbox
              label="I authorise this Quarantine Assignment under Restricted Operations"
              description="Required to assign it. Saving a draft does not authorise it."
              checked={authorised}
              onChange={(event) => {
                setAuthorised(event.target.checked)
                setErrors((c) => ({ ...c, authorised: '' }))
              }}
            />
            <FieldError id="qa-authorised-error" message={errors.authorised || undefined} />

            <div className={styles.chipsInline}>
              {editing ? (
                <>
                  <Button type="submit" loading={pending}>Save changes</Button>
                  {existingAssignment?.status === 'draft' && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => {
                        if (validate('assigned')) void submit('assigned')
                      }}
                    >
                      Save &amp; assign
                    </Button>
                  )}
                  <ButtonLink variant="secondary" to={backPath}>Cancel</ButtonLink>
                </>
              ) : (
                <>
                  <Button type="submit">Review &amp; assign</Button>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={pending && !reviewing}
                    disabled={pending}
                    onClick={() => {
                      if (validate('draft')) void submit('draft')
                    }}
                  >
                    Save as draft
                  </Button>
                </>
              )}
            </div>
          </form>
        </Card>

        <div className={styles.stack}>
          <Card title="Quarantine details">
            <DescriptionList
              items={[
                { label: 'Quarantine ID', value: q.id },
                { label: 'Estate', value: `${q.estate.id} · ${q.estate.name}` },
                { label: 'Division', value: `${q.division.id} · ${q.division.name}` },
                { label: 'Operational status', value: 'Restricted Operations' },
                { label: 'Related disease', value: q.disease ? `${q.disease.name} (${q.disease.id})` : notRecorded },
                { label: 'Severity', value: q.severity ?? notRecorded },
                { label: 'Linked observation', value: q.observationId },
                { label: 'Linked case', value: q.caseId ?? 'Not linked' },
                { label: 'Authorisation', value: authorised ? 'Authorised by you' : 'Required before assigning' },
              ]}
            />
          </Card>
          <Card title="Assignment summary">
            <DescriptionList
              items={[
                { label: 'Type', value: 'Quarantine Assignment' },
                { label: 'Quarantine', value: q.id },
                { label: 'Division', value: `${q.division.id} ${q.division.name}` },
                { label: 'Field Workers', value: selected.length > 0 ? selected.map((w) => w.fullName).join(', ') : 'Not selected' },
                { label: 'Assignments', value: selected.length > 1 ? `${selected.length} (one per Field Worker)` : selected.length },
                { label: 'Priority', value: priority },
                { label: 'Due date', value: dueDate },
              ]}
            />
          </Card>
        </div>
      </div>

      <Modal
        open={reviewing}
        title="Review assignment"
        size="large"
        dismissible={!pending}
        onClose={() => setReviewing(false)}
        footer={
          <>
            <Button variant="secondary" disabled={pending} onClick={() => setReviewing(false)}>
              Back to edit
            </Button>
            <Button loading={pending} onClick={() => void submit('assigned')}>
              {selected.length > 1 ? `Confirm and assign to ${selected.length} workers` : 'Confirm and assign'}
            </Button>
          </>
        }
      >
        <DescriptionList
          items={[
            { label: 'Type', value: `Quarantine Assignment · ${q.id}` },
            { label: 'Title', value: title },
            { label: 'Division', value: `${q.division.id} ${q.division.name}` },
            { label: `Field Workers (${selected.length})`, value: selected.map((w) => w.fullName).join(', ') },
            { label: 'Priority · due', value: `${priority} · ${dueDate}` },
            { label: 'Objective', value: objective },
            { label: 'Inspection focus', value: inspectionFocus },
            { label: 'Monitoring window', value: monitoringWindow },
          ]}
        />
      </Modal>
    </div>
  )
}
