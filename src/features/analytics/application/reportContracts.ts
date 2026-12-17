import { z } from 'zod'

const count = z.number().int().nonnegative()
const metric = z.number().nonnegative()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const instant = z.iso.datetime({ offset: true })
const item = z.object({ id: z.string(), name: z.string() })
const division = item.extend({ estateId: z.string() })
const status = z.enum(['submitted', 'resubmitted', 'in_review', 'verified', 'flagged', 'correction_requested', 'referred'])
const grain = z.enum(['day', 'week', 'month'])
const meta = z.object({ snapshotId: z.string(), asOf: instant.nullable(), timezone: z.literal('Asia/Colombo'), demo: z.literal(true) })
const reportMeta = meta.extend({ period: z.object({ from: date, to: date }) })
const viewToken = z.string().min(1).max(512).optional()
const report = z.object({ meta: reportMeta, viewToken })
const summary = z.object({
  totalObservations: count, verified: count, awaitingReview: count, reviewed: count, flagged: count,
  reviewRatePercent: metric, verificationRatePercent: metric, flagRatePercent: metric,
  countsByStatus: z.record(status, count),
})
const estateRow = item.extend({ ...summary.shape, confirmedDiagnoses: count })
const divisionRow = division.extend({ ...summary.shape, estateName: z.string(),
  topSuspectedDisease: item.extend({ count, tied: z.boolean() }).nullable() })
const plan = z.object({ requested: grain, granularity: grain, count, requestedCount: count, chartable: z.boolean(), reason: z.string() })
const bucket = z.object({ start: date, end: date, label: z.string() })
const captureTrend = z.object({ plan, buckets: z.array(bucket.extend({ count })) })
const diagnosis = z.object({ id: z.string(), caseId: z.string(), disease: item, confirmedAt: instant })
const page = <T extends z.ZodType>(row: T) => z.object({ rows: z.array(row), nextCursor: z.string().nullable() })
const locationMetric = z.object({ count })
const queueMetric = z.object({ open: count, waitingOverSevenDays: count, averageOpenAgeDays: metric })
const measure = z.enum(['suspected', 'confirmed', 'both'])
const period = z.enum(['7', '30', '90', 'custom'])
const options = z.object({ estates: z.array(item), divisions: z.array(division), diseases: z.array(item),
  statuses: z.array(status), periods: z.array(period), measures: z.array(measure) })
const diseaseCounts = item.extend({ suspected: count, confirmed: count })

export const reportSchemas = {
  dashboard: report.extend({ ...summary.shape, confirmedDiagnoses: count, estatesWithObservations: count,
    expertReferrals: count, trend: captureTrend, suspectedByDisease: z.array(item.extend({ count })), estateSummaries: z.array(estateRow) }),
  estates: report.extend({ rows: z.array(estateRow.extend({ suspectedByDisease: z.array(item.extend({ count })) })),
    totals: summary.extend({ confirmedDiagnoses: count }) }),
  divisions: report.extend({ estates: z.array(item), rows: z.array(divisionRow) }),
  observations: report.extend({ ...summary.shape, awaitingReviewRatePercent: metric, trend: captureTrend,
    estates: z.array(estateRow), divisions: z.array(divisionRow) }),
  diseases: report.extend({ estates: z.array(item), divisions: z.array(division), rows: z.array(diseaseCounts.extend({
    percentage: metric, suspectedByEstate: z.array(locationMetric.extend({ estateId: z.string() })),
    suspectedByDivision: z.array(locationMetric.extend({ divisionId: z.string() })),
    confirmedByEstate: z.array(locationMetric.extend({ estateId: z.string() })),
    confirmedByDivision: z.array(locationMetric.extend({ divisionId: z.string() })),
  })) }),
  'suspected-vs-confirmed': report.extend({
    trend: z.object({ plan, buckets: z.array(bucket.extend({ suspected: count, confirmed: count, awaiting: count })) }),
    confirmedDiagnoses: count, byDisease: z.array(diseaseCounts),
    diagnoses: page(diagnosis.extend({ observationId: z.string() })),
    awaitingDiagnosis: z.object({ total: count, caseIds: z.array(z.string()), truncated: z.boolean() }),
    unlinkedReferrals: z.object({ total: count, referralIds: z.array(z.string()), truncated: z.boolean() }),
  }),
  bottlenecks: report.extend({ ...queueMetric.shape, pendingCorrectionApprovals: count,
    averageAgeByStatus: z.partialRecord(status, metric),
    queue: page(z.object({ id: z.string(), divisionId: z.string(), divisionName: z.string(), estateId: z.string(),
      estateName: z.string(), capturedAt: instant, status, ageDays: count, overdue: z.boolean(),
      suspectedDisease: item.nullable(), diagnosis: diagnosis.nullable() })),
    byEstate: z.array(item.extend(queueMetric.shape)), byDivision: z.array(division.extend(queueMetric.shape)),
  }),
  filters: report.extend({ options, applied: z.object({ estateId: z.string().nullable(), divisionId: z.string().nullable(),
    period, diseaseId: z.string().nullable(), query: z.string(), statuses: z.array(status), measure }),
    rows: z.array(divisionRow.extend({ confirmedDiagnoses: count })) }),
  freshness: z.object({ meta, viewToken, checkedAt: instant.nullable(), lastFullRefreshAt: instant.nullable(),
    refreshSchedule: z.object({ frequency: z.string(), localTime: z.string(), timezone: z.string() }).nullable(),
    summary: z.object({ total: count, fresh: count, delayed: count, unknown: count }),
    datasets: z.array(item.extend({ updatedAt: instant.nullable(), frequency: z.string().nullable(),
      status: z.enum(['fresh', 'delayed', 'unknown']), ageHours: count.nullable() })),
  }),
}

export type ReportName = keyof typeof reportSchemas
export type ReportData<K extends ReportName> = z.output<typeof reportSchemas[K]>
export type FilterOptions = ReportData<'filters'>['options']
export type ReviewStatusKey = z.output<typeof status>
export type LoadedReport = { [K in ReportName]: { name: K; data: ReportData<K> } }[ReportName]
