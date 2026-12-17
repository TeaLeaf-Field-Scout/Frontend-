import '../analytics-utilities.css'
import { useAnalyticsServices } from '../services/analyticsServices'
import { HttpAnalyticsPage } from './HttpAnalyticsPage'
import { AnalyticsPage } from '../components/AnalyticsPage'
import { BottlenecksView, ReportingFiltersView } from './OperationsViews'
import { DashboardView, DivisionsView, EstatesView } from './OverviewViews'
import { DiseasesView, ObservationsView, TrendsView } from './StatisticsViews'

function LocalOrFixturePage(props: Parameters<typeof AnalyticsPage>[0]) {
  const { localReports, localEstateExport } = useAnalyticsServices()
  return localReports ? <HttpAnalyticsPage screen={props.screen} read={localReports} sendExport={localEstateExport} /> : <AnalyticsPage {...props} />
}

/** AN-01 /analytics */
export function AnalyticsDashboardPage() {
  return <LocalOrFixturePage screen="dashboard" view={DashboardView} />
}

/** AN-02 /analytics/estates */
export function EstateOverviewPage() {
  return <LocalOrFixturePage screen="estates" view={EstatesView} />
}

/** AN-03 /analytics/divisions */
export function DivisionOverviewPage() {
  return <LocalOrFixturePage screen="divisions" view={DivisionsView} />
}

/** AN-04 /analytics/observations */
export function ObservationStatisticsPage() {
  return <LocalOrFixturePage screen="observations" view={ObservationsView} />
}

/** AN-05 /analytics/diseases */
export function DiseaseDistributionPage() {
  return <LocalOrFixturePage screen="diseases" view={DiseasesView} />
}

/** AN-06 /analytics/suspected-vs-confirmed */
export function SuspectedVsConfirmedPage() {
  return <LocalOrFixturePage screen="trends" view={TrendsView} />
}

/** AN-07 /analytics/bottlenecks */
export function ReviewBottlenecksPage() {
  return <LocalOrFixturePage screen="bottlenecks" view={BottlenecksView} />
}

/** AN-08 /analytics/filters */
export function ReportingFiltersPage() {
  return <LocalOrFixturePage screen="filters" view={ReportingFiltersView} />
}
