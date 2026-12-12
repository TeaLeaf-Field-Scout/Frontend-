import { z } from 'zod'

export const measurementSummarySchema = z.object({
  id: z.string(), name: z.string(), samples: z.number(), bushes: z.number(), latestOn: z.string().nullable(),
})

export const measurementReportSchema = measurementSummarySchema.omit({ id: true, name: true }).extend({
  diseaseFiltered: z.boolean(),
  byBlock: z.array(measurementSummarySchema),
  byDivision: z.array(measurementSummarySchema),
  byEstate: z.array(measurementSummarySchema),
  history: z.array(z.object({
    start: z.string(), end: z.string(), label: z.string(),
    samples: z.number(), averageLeaves: z.number().nullable(),
  })),
})

export type MeasurementReport = z.infer<typeof measurementReportSchema>
