import { Badge } from '@/shared/components'
import { observationLinkPath } from '../../dev/reviewPreviewPaths'
import type { Referral, ReviewObservation } from '../../domain/models'
import { LinkStatusBadge } from './badges'
import { linkedCaseId, notRecorded } from './format'
import { IdLink } from './parts'

export function ReferralLinkStatus({ referral }: { referral: Referral }) {
  return referral.linkStatus === 'pending_case_link' || linkedCaseId(referral)
    ? <LinkStatusBadge status={referral.linkStatus} />
    : <Badge tone="neutral">Case link unavailable</Badge>
}

export function ReferralObservationLink({ observations, reference }: {
  observations: readonly ReviewObservation[]
  reference: ReviewObservation
}) {
  const id: unknown = reference.id
  if (typeof id !== 'string' || !id.trim()) return notRecorded
  const matches = observations.filter((observation) => observation.id === id)
  if (matches.length === 1 && matches[0].estate.id === reference.estate.id
    && matches[0].division.id === reference.division.id) {
    const destination = observationLinkPath(id)
    if (destination) return <IdLink to={destination}>{id}</IdLink>
  }
  return `${id} · unavailable`
}
