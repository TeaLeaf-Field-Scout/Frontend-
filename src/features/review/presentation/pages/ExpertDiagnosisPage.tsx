import { useLocation, useParams } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/shared/components'
import { resolvePreviewReferral, reviewPreviewPaths } from '../../dev/reviewPreviewPaths'
import { scopedReferrals } from '../../domain/rules'
import { CaseStatusBadge, QueryBoundary } from '../components/badges'
import { linkedCaseId, notRecorded, recordedReferralDate } from '../components/format'
import { Fields } from '../components/parts'
import { ReferralLinkStatus, ReferralObservationLink } from '../components/referralPresentation'
import styles from '../components/review.module.css'
import { useReviewWorkspace } from '../services/queries'

export function ExpertDiagnosisPage() {
  const { referralId } = useParams()
  const { search } = useLocation()
  const query = useReviewWorkspace()
  const back = { to: reviewPreviewPaths.referrals(search), label: 'Back to Expert Referrals' }

  return (
    <div className={`${styles.page} ${styles.referralContent}`}>
      <QueryBoundary query={query} label="expert diagnosis">
        {(workspace) => {
          const referral = resolvePreviewReferral(scopedReferrals(workspace), referralId)
          if (!referral) {
            return (
              <Card>
                <EmptyState title="Expert diagnosis details unavailable"
                  message="This referral could not be uniquely resolved in the preview workspace."
                  action={<ButtonLink variant="secondary" to={back.to}>{back.label}</ButtonLink>} />
              </Card>
            )
          }

          const { diagnosis, observation } = referral
          const caseId = linkedCaseId(referral)
          return (
            <>
              <PageHeader title={`Expert Diagnosis · ${referral.id}`} back={back} />
              <div className={styles.split}>
                <Card title="Referral and case">
                  <Fields items={[
                    { label: 'Referral ID', value: referral.id },
                    { label: 'Observation', value: <ReferralObservationLink observations={workspace.observations} reference={observation} /> },
                    { label: 'Estate', value: observation.estate.name || observation.estate.id },
                    { label: 'Division', value: observation.division.name || observation.division.id },
                    { label: 'Expert', value: referral.expert.fullName.trim() || notRecorded },
                    { label: 'Referred', value: recordedReferralDate(referral.referredAt) },
                    { label: 'Link status', value: <ReferralLinkStatus referral={referral} /> },
                    { label: 'Case ID', value: caseId ?? notRecorded },
                    ...(caseId ? [
                      { label: 'Case status', value: referral.caseStatus ? <CaseStatusBadge status={referral.caseStatus} /> : notRecorded },
                      { label: 'Case created', value: recordedReferralDate(referral.caseCreatedAt) },
                    ] : []),
                  ]} />
                </Card>
                <Card title="Recorded diagnosis">
                  <Fields items={[
                    { label: 'Suspected disease', value: observation.suspectedDisease.name || notRecorded },
                    { label: 'Confirmed diagnosis', value: diagnosis?.disease.name || notRecorded },
                    { label: 'Diagnosed', value: recordedReferralDate(diagnosis?.at ?? null) },
                    { label: 'Expert statement', value: diagnosis?.statement || notRecorded },
                    ...(diagnosis?.severity ? [{ label: 'Severity', value: diagnosis.severity }] : []),
                  ]} />
                </Card>
              </div>
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
