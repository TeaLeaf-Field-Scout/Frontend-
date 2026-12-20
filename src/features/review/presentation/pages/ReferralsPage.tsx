import { useLocation, useNavigate } from 'react-router'
import { ButtonLink, Card, DataTable, EmptyState, PageHeader, Timeline, type TimelineItem } from '@/shared/components'
import { readReferralContext, referralSearch, resolvePreviewReferral, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import type { Referral } from '../../domain/models'
import { scopedReferrals } from '../../domain/rules'
import { CaseStatusBadge, QueryBoundary } from '../components/badges'
import { formatDate, linkedCaseId, notRecorded, recordedReferralDate } from '../components/format'
import { Fields, Person } from '../components/parts'
import { ReferralLinkStatus, ReferralObservationLink } from '../components/referralPresentation'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

function recordedReferralId(id: unknown) {
  return typeof id === 'string' && id.trim() ? id : ''
}

function diagnosisLabel(referral: Referral) {
  return referral.diagnosis?.disease.name
    || (referral.caseStatus === 'awaiting_diagnosis' && linkedCaseId(referral)
      ? 'Awaiting diagnosis'
      : 'Diagnosis record unavailable')
}

export function ReferralsPage() {
  const query = useReviewWorkspace()
  const { search } = useLocation()
  const navigate = useNavigate()
  const context = readReferralContext(search)

  return (
    <div className={styles.page}>
      <PageHeader title="Expert Referral Status" subtitle="Recorded case links and diagnoses for referrals in your workspace." />
      <QueryBoundary query={query} label="expert referrals">
        {(workspace) => {
          const referrals = scopedReferrals(workspace).sort((a, b) =>
            b.referredAt.slice(0, 10).localeCompare(a.referredAt.slice(0, 10))
              || recordedReferralId(a.id).localeCompare(recordedReferralId(b.id)),
          )
          const rows = referrals.map((referral, index) => ({
            referral,
            index,
            selectable: resolvePreviewReferral(referrals, referral.id) === referral,
          }))
          const explicitSelection = resolvePreviewReferral(referrals, context.selected)
          const selected = explicitSelection ?? resolvePreviewReferral(referrals, context.sent) ?? rows.find((row) => row.selectable)?.referral
          const detailsSearch = referralSearch(search, explicitSelection?.id ?? '')

          return (
            <>
              <Card>
                <DataTable
                  caption="Expert referrals"
                  rows={rows}
                  rowKey={({ index }) => String(index)}
                  empty={<EmptyState title="No referrals in your scope" icon="send" />}
                  columns={[
                    {
                      id: 'referral', header: 'Referral', cell: ({ referral, selectable }) => selectable ? (
                        <button type="button" className={styles.linkButton} aria-pressed={referral.id === selected?.id} onClick={() => void navigate({ search: referralSearch(search, referral.id) }, { replace: true })}>
                          {referral.id}
                        </button>
                      ) : recordedReferralId(referral.id) || notRecorded,
                    },
                    { id: 'observation', header: 'Observation', cell: ({ referral }) => <ReferralObservationLink observations={workspace.observations} reference={referral.observation} /> },
                    { id: 'case', header: 'Case', cell: ({ referral }) => linkedCaseId(referral) ?? notRecorded },
                    { id: 'expert', header: 'Expert', cell: ({ referral }) => referral.expert.fullName.trim() ? <Person name={referral.expert.fullName} /> : notRecorded },
                    { id: 'referred', header: 'Referred', cell: ({ referral }) => recordedReferralDate(referral.referredAt, formatDate) },
                    {
                      id: 'link', header: 'Link status', cell: ({ referral }) => <ReferralLinkStatus referral={referral} />,
                    },
                    {
                      id: 'caseStatus', header: 'Case status', cell: ({ referral }) => linkedCaseId(referral) && referral.caseStatus
                        ? <CaseStatusBadge status={referral.caseStatus} />
                        : notRecorded,
                    },
                    { id: 'suspected', header: 'Suspected', cell: ({ referral }) => referral.observation.suspectedDisease.name || notRecorded },
                    { id: 'confirmed', header: 'Confirmed', cell: ({ referral }) => diagnosisLabel(referral) },
                  ]}
                />
              </Card>
              {selected && <ReferralProgress referral={selected} detailsPath={reviewPreviewPaths.expertDiagnosis(selected.id, detailsSearch)} />}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function ReferralProgress({ referral, detailsPath }: { referral: Referral; detailsPath: string }) {
  const { id, observation, diagnosis } = referral
  const caseId = linkedCaseId(referral)
  const items: TimelineItem[] = [
    {
      id: 'referred', title: 'Referred by supervisor',
      detail: `${recordedReferralDate(referral.referredAt)} · ${referral.referredBy.fullName || notRecorded}`, state: 'done',
    },
    caseId
      ? { id: 'case', title: `Linked case: ${caseId}`, detail: `Case created: ${recordedReferralDate(referral.caseCreatedAt)}`, state: 'done' }
      : { id: 'case', title: referral.linkStatus === 'pending_case_link' ? 'Waiting for case link' : 'Case link unavailable', state: 'open' },
    diagnosis
      ? { id: 'diagnosis', title: `Recorded diagnosis: ${diagnosis.id}`, detail: recordedReferralDate(diagnosis.at), state: 'done' }
      : { id: 'diagnosis', title: diagnosisLabel(referral), state: 'open' },
  ]

  return (
    <div className={`${styles.split} ${styles.referralContent}`} aria-live="polite">
      <Card title={`${id} progress`}>
        <Timeline label={`${id} progress`} items={items} />
      </Card>
      <Card title="Suspected vs confirmed"
        action={<ButtonLink to={detailsPath} variant="secondary">View diagnosis details</ButtonLink>}>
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
