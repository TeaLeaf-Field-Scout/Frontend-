import { createContext } from 'react'

interface QueueNavigationState {
  observationQueueEntry: string
  returnToObservationQueue?: boolean
}

interface QueueNavigation {
  searches: ReadonlyMap<string, string>
  remember(entry: string, search: string): void
}

// The preview layout owns this memory for as long as the review routes are mounted.
export const ObservationQueueNavigationContext = /* @__PURE__ */ createContext<QueueNavigation | null>(null)

export function readQueueNavigationState(state: unknown): QueueNavigationState | undefined {
  if (typeof state !== 'object' || state === null || !('observationQueueEntry' in state)
    || typeof state.observationQueueEntry !== 'string' || !/^[a-z0-9]{1,32}$/.test(state.observationQueueEntry)) return undefined
  return {
    observationQueueEntry: state.observationQueueEntry,
    returnToObservationQueue: 'returnToObservationQueue' in state && state.returnToObservationQueue === true,
  }
}

export function queueReturnState(state: unknown): QueueNavigationState | undefined {
  const queue = readQueueNavigationState(state)
  return queue && { observationQueueEntry: queue.observationQueueEntry, returnToObservationQueue: true }
}

export const archivedObservationOrigin = 'observation-history'

export function observationNavigationState(state: unknown) {
  return state === archivedObservationOrigin ? archivedObservationOrigin : readQueueNavigationState(state)
}
