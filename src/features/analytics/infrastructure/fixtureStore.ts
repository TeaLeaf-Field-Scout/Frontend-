import { seed } from './fixtureSeed'

export const FIXTURE_REFERENCE_DATE = '2026-10-21T10:00:00+05:30'

export type FixtureReviewStatus = 'submitted' | 'resubmitted' | 'in_review' | 'verified' | 'flagged' | 'correction_requested' | 'referred'

interface NamedRecord { id: string; name: string }

export interface FixtureDatabase {
  estates: NamedRecord[]
  divisions: (NamedRecord & { estateId: string })[]
  users: { id: string; status: string; role: string; estateIds: string[]; divisionIds: string[] }[]
  observations: { id: string; divisionId: string; capturedAt: string; reviewStatus: FixtureReviewStatus; suspectedDiseaseId: string }[]
  corrections: { observationId: string; status: string }[]
  referrals: {
    id: string
    observationId: string
    caseId: string | null
    caseStatus: string | null
    linkStatus: string
    diagnosis: { id: string; at: string; diseaseId: string } | null
  }[]
}

export function createSeedDatabase(): FixtureDatabase {
  return structuredClone(seed)
}

export class FixtureStore {
  private readonly data = createSeedDatabase()

  private readonly latency: number

  constructor({ latencyMs = 0 } = {}) {
    this.latency = latencyMs
  }

  read<T>(select: (data: FixtureDatabase) => T): T {
    return select(structuredClone(this.data))
  }

  write(update: (data: FixtureDatabase) => void): void {
    update(this.data)
  }

  async run<T>(action: () => T, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted()
    const latency = this.latency
    if (latency > 0) {
      await new Promise<void>((resolve, reject) => {
        function abort() {
          clearTimeout(timer)
          reject(signal?.reason)
        }
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', abort)
          resolve()
        }, latency)
        signal?.addEventListener('abort', abort, { once: true })
      })
    }
    signal?.throwIfAborted()
    return action()
  }
}
