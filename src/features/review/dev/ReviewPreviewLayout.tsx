import { useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { Banner, PageBreadcrumbsProvider } from '@/shared/components'
import { fixedClock } from '@/shared/utilities/clock'
import { createReviewUseCases } from '../application/reviewUseCases'
import { createFixtureReviewAdapter } from '../infrastructure/fixtureReviewAdapter'
import { ReviewContext, type ReviewServices } from '../presentation/services/reviewServices'
import { ObservationQueueNavigationContext } from './observationQueueNavigation'
import styles from './ReviewPreviewLayout.module.css'

const previewClock = fixedClock('2026-10-21T10:00:00+05:30')

export function ReviewPreviewLayout() {
  const [searches, setSearches] = useState<ReadonlyMap<string, string>>(() => new Map())
  const services = useMemo<ReviewServices>(() => ({
    port: createReviewUseCases(createFixtureReviewAdapter({ clock: previewClock })),
    demo: true,
    clock: previewClock,
  }), [])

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
