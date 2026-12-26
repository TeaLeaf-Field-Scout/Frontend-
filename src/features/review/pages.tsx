import { contractPending } from '@/shared/api'
import { systemClock } from '@/shared/utilities/clock'
import { ReviewDashboardPage } from './presentation/pages/ReviewDashboardPage'
import { ReviewContext, type ReviewServices } from './presentation/services/reviewServices'

// Identity queue access does not supply the observation workspace or authorize writes.
const unavailable = async () => contractPending('review.authorizedWorkspace')
const services: ReviewServices = {
  demo: false,
  clock: systemClock,
  port: {
    getWorkspace: unavailable,
    getObservationReview: unavailable,
    claim: unavailable,
    verify: unavailable,
    flag: unavailable,
    requestCorrection: unavailable,
    refer: unavailable,
    approveCorrection: unavailable,
    rejectCorrection: unavailable,
    simulateRevisionApplied: unavailable,
    simulateResubmission: unavailable,
    recordExpertDiagnosis: unavailable,
    closeExpertCase: unavailable,
    quarantineDivision: unavailable,
    releaseDivisionQuarantine: unavailable,
    endProcess: unavailable,
    exportList: unavailable,
  },
}

export function ReviewWorkspace() {
  return <ReviewContext.Provider value={services}><ReviewDashboardPage /></ReviewContext.Provider>
}
