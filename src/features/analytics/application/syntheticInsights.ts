import { z } from 'zod'
import { measurementReportSchema } from './measurementReportContract'

const point = z.object({
  id: z.string(), blockId: z.string(), date: z.string(),
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  disease: z.string().nullable(),
})
const block = z.object({ id: z.string(), name: z.string(), divisionId: z.string() })
export const syntheticInsightsSchema = z.object({
  synthetic: z.literal(true),
  snapshotAsOf: z.string(),
  measurementReport: measurementReportSchema,
  blocks: z.array(block),
  captures: z.array(point),
  confirmations: z.array(point),
  comparison: z.array(block.extend({ observations: z.number(), suspectedTagged: z.number(), verified: z.number(), confirmed: z.number(), awaitingReview: z.number(), flagged: z.number() })),
  measurements: z.array(z.object({ bushId: z.string(), blockId: z.string(), measuredOn: z.string(), leafCount: z.number() })),
})
export type SyntheticPoint = z.infer<typeof point>
export type SyntheticInsightsReader = (query: string, signal: AbortSignal) => Promise<z.infer<typeof syntheticInsightsSchema>>
