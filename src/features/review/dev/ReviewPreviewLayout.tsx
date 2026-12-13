import { useState } from 'react'
import { Outlet } from 'react-router'
import { Banner, PageBreadcrumbsProvider } from '@/shared/components'
import { fixedClock } from '@/shared/utilities/clock'
import type { ReviewPort } from '../application/ports'
import { ReviewContext, type ReviewServices } from '../presentation/services/reviewServices'
import { dashboardWorkspace } from '../testing/dashboardWorkspace'
import { getObservationReviewFixture } from '../testing/observationDetailsFixture'
import { ObservationQueueNavigationContext } from './observationQueueNavigation'
import styles from './ReviewPreviewLayout.module.css'

async function unavailable(): Promise<never> {
  throw new Error('This operation is unavailable in the Review development preview')
}

const port: ReviewPort = {
  async getWorkspace(signal) {
    signal?.throwIfAborted()
    return structuredClone(dashboardWorkspace)
  },
  getObservationReview: getObservationReviewFixture,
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
}

const services: ReviewServices = {
  port,
  demo: true,
  clock: fixedClock('2026-10-21T10:00:00+05:30'),
}

export function ReviewPreviewLayout() {
  const [searches, setSearches] = useState<ReadonlyMap<string, string>>(() => new Map())

  function remember(entry: string, search: string) {
    setSearches((previous) => previous.get(entry) === search ? previous : new Map(previous).set(entry, search))
  }

  return (
    <ReviewContext.Provider value={services}>
      <div className={styles.preview}>
        <Banner tone="warning" title="Development Preview — Fixture Data" />
        {/* Keep the shell on the preview route breadcrumbs instead of the production links set by Review pages. */}
        <PageBreadcrumbsProvider>
          <ObservationQueueNavigationContext.Provider value={{ searches, remember }}>
            <Outlet />
          </ObservationQueueNavigationContext.Provider>
        </PageBreadcrumbsProvider>
      </div>
    </ReviewContext.Provider>
  )
}
