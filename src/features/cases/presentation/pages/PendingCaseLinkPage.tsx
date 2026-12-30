import { Link, useNavigate, useParams } from 'react-router'
import { newIdempotencyKey } from '@/shared/api'
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  usePageBreadcrumbs,
  useToast,
} from '@/shared/components'
import type { PendingReferralSummary } from '../../domain/models'
import { canLinkReferral } from '../../domain/rules'
import { CaseStatusBadge, CasesQueryBoundary } from '../components/badges'
import sharedStyles from '../components/cases.module.css'
import {
  casesErrorText,
  casesPaths,
  formatCaseDateTime,
} from '../components/format'
import { CaseFields, CaseIdLink } from '../components/parts'
import { useCasesActions, useCasesWorkspace } from '../services/queries'
import styles from './styles/PendingCaseLinkPage.module.css'

const PENDING_LINK_STATUS = 'pending_case_link' as const
const NOT_RECORDED_LABEL = 'Not recorded'

/**
 * CASE-10: Pending Case Link.
 * Allows Disease Experts to inspect supervisor referrals and link valid referrals to new Cases.
 */
export function PendingCaseLinkPage() {
  const { referralId } = useParams()

  usePageBreadcrumbs(
    referralId
      ? [
          { label: 'Cases', to: casesPaths.dashboard },
          { label: 'Pending Case Links', to: casesPaths.referrals },
          { label: referralId },
        ]
      : [
          { label: 'Cases', to: casesPaths.dashboard },
          { label: 'Pending Case Links' },
        ],
  )

  const navigate = useNavigate()
  const workspaceQuery = useCasesWorkspace()
  const { linkPendingReferral } = useCasesActions()
  const toast = useToast()

  async function handleLink(referral: PendingReferralSummary) {
    if (!canLinkReferral(referral)) {
      toast.show({
        tone: 'warning',
        title: 'Referral cannot be linked',
        message: 'This referral is no longer pending.',
      })
      return
    }

    try {
      const createdCase = await linkPendingReferral.mutateAsync({
        referral,
        meta: {
          idempotencyKey: newIdempotencyKey(),
        },
      })

      toast.show({
        tone: 'success',
        title: 'Case created successfully',
        message: `Case ${createdCase.id} has been created.`,
      })

      navigate(casesPaths.case(createdCase.id))
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Could not link referral',
        message: casesErrorText(error),
      })
    }
  }

  return (
    <CasesQueryBoundary query={workspaceQuery} label="pending referrals">
      {(workspace) => {
        const pendingReferrals = workspace.pendingReferrals.filter(
          (referral) => referral.status === PENDING_LINK_STATUS,
        )

        if (!referralId) {
          return (
            <main className={sharedStyles.page}>
              <PageHeader
                title="Pending Case Links"
                subtitle="Review pending referrals before creating Cases."
              />

              <Card title="Pending referrals">
                {pendingReferrals.length === 0 ? (
                  <EmptyState
                    title="No pending referrals"
                    message="There are currently no referrals waiting for case linking."
                    icon="check"
                  />
                ) : (
                  <ul className={sharedStyles.attentionList}>
                    {pendingReferrals.map((referral) => (
                      <li key={referral.referralId}>
                        <Link
                          to={casesPaths.referral(referral.referralId)}
                          className={sharedStyles.attentionLink}
                        >
                          <span>
                            <span className={sharedStyles.attentionTitle}>
                              {referral.referralId}
                            </span>

                            <span className={sharedStyles.attentionDetail}>
                              Observation: {referral.observationId}
                            </span>

                            <span className={sharedStyles.attentionDetail}>
                              Estate: {referral.estateId}
                              {' · '}
                              Division: {referral.divisionId}
                            </span>
                          </span>

                          <Badge tone="warning">Pending</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </main>
          )
        }

        const referral = pendingReferrals.find((item) => item.referralId === referralId)

        if (!referral) {
          return (
            <main className={sharedStyles.page}>
              <PageHeader
                title="Referral not found"
                back={{
                  to: casesPaths.referrals,
                  label: 'Pending referrals',
                }}
              />

              <EmptyState
                title="Referral unavailable"
                message="This referral does not exist or is no longer pending."
                icon="search"
                action={(
                  <ButtonLink to={casesPaths.referrals} variant="secondary">
                    View pending referrals
                  </ButtonLink>
                )}
              />
            </main>
          )
        }

        const canLink = canLinkReferral(referral)
        const suspectedDisease = referral.suspectedDiseaseId
          ? workspace.diseases.find((item) => item.id === referral.suspectedDiseaseId)
          : undefined

        return (
          <main className={sharedStyles.page}>
            <PageHeader
              title="Link Pending Referral"
              subtitle={`Observation ${referral.observationId} · ${referral.divisionId} (${referral.estateId})`}
              back={{
                to: casesPaths.referrals,
                label: 'Pending referrals',
              }}
              actions={<CaseStatusBadge status="pending_link" />}
            />

            <div className={sharedStyles.decisionGrid}>
              <Card title="Incoming Referral Details">
                <CaseFields
                  items={[
                    { label: 'Referral ID', value: referral.referralId },
                    { label: 'Observation ID', value: referral.observationId },
                    { label: 'Estate', value: referral.estateId },
                    { label: 'Division', value: referral.divisionId },
                    { label: 'Submitted', value: formatCaseDateTime(referral.submittedAt) },
                    { label: 'Status', value: <Badge tone="warning">Pending case link</Badge> },
                    {
                      label: 'Suspected disease',
                      value: suspectedDisease ? (
                        <CaseIdLink to={casesPaths.disease(suspectedDisease.id)}>
                          {suspectedDisease.name} ({suspectedDisease.code})
                        </CaseIdLink>
                      ) : (
                        referral.suspectedDiseaseId ?? NOT_RECORDED_LABEL
                      ),
                    },
                  ]}
                />
              </Card>

              <Card title="Link Referral">
                <div className={styles.actionContent}>
                  <div className={sharedStyles.diseaseBox}>
                    <span className={sharedStyles.sectionEyebrow}>
                      Case linkage · {referral.referralId}
                    </span>
                    <p className={sharedStyles.note}>
                      Creates an expert Case record for {referral.referralId} ({referral.observationId}) and moves it to Awaiting Diagnosis.
                    </p>
                  </div>

                  <div className={sharedStyles.actionsInline}>
                    <ButtonLink variant="secondary" to={casesPaths.referrals}>
                      Cancel
                    </ButtonLink>
                    <Button
                      icon="link"
                      loading={linkPendingReferral.isPending}
                      loadingLabel="Creating case..."
                      disabled={!canLink || linkPendingReferral.isPending}
                      onClick={() => void handleLink(referral)}
                    >
                      Link referral to case
                    </Button>
                  </div>

                  {!canLink && (
                    <p className={sharedStyles.note}>
                      This referral is no longer eligible for linking.
                    </p>
                  )}
                </div>
              </Card>
            </div>
          </main>
        )
      }}
    </CasesQueryBoundary>
  )
}
