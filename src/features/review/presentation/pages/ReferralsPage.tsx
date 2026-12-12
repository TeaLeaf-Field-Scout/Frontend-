import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Badge, Card, DataTable, EmptyState, PageHeader, Timeline, type TimelineItem } from '@/shared/components'
import { reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import type { Referral, ReviewObservation } from '../../domain/models'
import { scopedReferrals } from '../../domain/rules'
import { CaseStatusBadge, LinkStatusBadge, QueryBoundary } from '../components/badges'
import { formatDate, formatDateTime } from '../components/format'
import { Fields, IdLink, Person } from '../components/parts'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

const notRecorded = 'Not recorded'

function recordedDate(value: string | null, format = formatDateTime) {
  return value && Number.isFinite(Date.parse(value)) ? format(value) : notRecorded
}

function linkedCaseId(referral: Referral) {
  return referral.linkStatus === 'linked' ? referral.caseId?.trim() || null : null
}

function diagnosisLabel(referral: Referral) {
  return referral.diagnosis?.disease.name
    || (referral.caseStatus === 'awaiting_diagnosis' && linkedCaseId(referral)
      ? 'Awaiting diagnosis'
      : 'Diagnosis record unavailable')
}

function observationLink(observations: ReviewObservation[], reference: ReviewObservation) {
  const matches = observations.filter(({ id }) => id === reference.id)
  return matches.length === 1 && matches[0].estate.id === reference.estate.id
    && matches[0].division.id === reference.division.id
    ? <IdLink to={reviewPreviewPaths.observation(reference.id)}>{reference.id}</IdLink>
    : <>{reference.id} · unavailable</>
}

export function ReferralsPage() {
  const query = useReviewWorkspace()
  const [params] = useSearchParams()
  const [selectedId, setSelectedId] = useState(() => params.get('sent'))

  return (
    <div className={styles.page}>
      <PageHeader title="Expert Referral Status" subtitle="Recorded case links and diagnoses for referrals in your workspace." />
      <QueryBoundary query={query} label="expert referrals">
        {(workspace) => {
          const referrals = scopedReferrals(workspace).sort((a, b) =>
            b.referredAt.slice(0, 10).localeCompare(a.referredAt.slice(0, 10)) || a.id.localeCompare(b.id),
          )
          const selected = referrals.find(({ id }) => id === selectedId) ?? referrals[0]

          return (
            <>
              <Card>
                <DataTable<Referral>
                  caption="Expert referrals"
                  rows={referrals}
                  rowKey={(row) => row.id}
                  onRowActivate={(row) => setSelectedId(row.id)}
                  rowLabel={(row) => `Show progress for ${row.id}`}
                  empty={<EmptyState title="No referrals in your scope" icon="send" />}
                  columns={[
                    {
                      id: 'referral', header: 'Referral', cell: (row) => (
                        <button type="button" className={styles.linkButton} aria-pressed={row.id === selected?.id} onClick={() => setSelectedId(row.id)}>
                          {row.id}
                        </button>
                      ),
                    },
                    { id: 'observation', header: 'Observation', cell: (row) => observationLink(workspace.observations, row.observation) },
                    { id: 'case', header: 'Case', cell: (row) => linkedCaseId(row) ?? notRecorded },
                    { id: 'expert', header: 'Expert', cell: (row) => row.expert.fullName.trim() ? <Person name={row.expert.fullName} /> : notRecorded },
                    { id: 'referred', header: 'Referred', cell: (row) => recordedDate(row.referredAt, formatDate) },
                    {
                      id: 'link', header: 'Link status', cell: (row) => row.linkStatus === 'pending_case_link' || linkedCaseId(row)
                        ? <LinkStatusBadge status={row.linkStatus} />
                        : <Badge tone="neutral">Case link unavailable</Badge>,
                    },
                    {
                      id: 'caseStatus', header: 'Case status', cell: (row) => linkedCaseId(row) && row.caseStatus
                        ? <CaseStatusBadge status={row.caseStatus} />
                        : notRecorded,
                    },
                    { id: 'suspected', header: 'Suspected', cell: (row) => row.observation.suspectedDisease.name || notRecorded },
                    { id: 'confirmed', header: 'Confirmed', cell: (row) => diagnosisLabel(row) },
                  ]}
                />
              </Card>
              {selected && <ReferralProgress referral={selected} />}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function ReferralProgress({ referral }: { referral: Referral }) {
  const { id, observation, diagnosis } = referral
  const caseId = linkedCaseId(referral)
  const items: TimelineItem[] = [
    {
      id: 'referred', title: 'Referred by supervisor',
      detail: `${recordedDate(referral.referredAt)} · ${referral.referredBy.fullName || notRecorded}`, state: 'done',
    },
    caseId
      ? { id: 'case', title: `Linked case: ${caseId}`, detail: `Case created: ${recordedDate(referral.caseCreatedAt)}`, state: 'done' }
      : { id: 'case', title: referral.linkStatus === 'pending_case_link' ? 'Waiting for case link' : 'Case link unavailable', state: 'open' },
    diagnosis
      ? { id: 'diagnosis', title: `Recorded diagnosis: ${diagnosis.id}`, detail: recordedDate(diagnosis.at), state: 'done' }
      : { id: 'diagnosis', title: diagnosisLabel(referral), state: 'open' },
  ]

  return (
    <div className={styles.split} aria-live="polite">
      <Card title={`${id} progress`}>
        <Timeline label={`${id} progress`} items={items} />
      </Card>
      <Card title="Suspected vs confirmed">
        <Fields items={[
          { label: 'Suspected (field)', value: observation.suspectedDisease.name || notRecorded },
          { label: 'Confirmed (expert)', value: diagnosisLabel(referral) },
          { label: 'Catalog version', value: observation.catalogVersion },
          { label: 'Statement', value: diagnosis?.statement || notRecorded },
        ]} />
      </Card>
    </div>
  )
}
