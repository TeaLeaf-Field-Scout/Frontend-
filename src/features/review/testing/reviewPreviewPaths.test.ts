import { describe, expect, it } from 'vitest'
import { reviewPreviewPaths } from '../dev/reviewPreviewPaths'

describe('Review preview paths', () => {
  it('encodes a raw observation ID exactly once in detail and comparison links', () => {
    expect(reviewPreviewPaths.observation('OBS/005 %?#')).toBe('/dev/reviews/observations/OBS%2F005%20%25%3F%23')
    expect(reviewPreviewPaths.compare('OBS/005 %?#')).toBe('/dev/reviews/observations/OBS%2F005%20%25%3F%23/compare')
  })

  it('retains the queue status while dropping start and unrelated parameters', () => {
    const search = '?start=1&status=resubmitted&other=value'
    expect(reviewPreviewPaths.queue(search)).toBe('/dev/reviews?status=resubmitted')
    expect(reviewPreviewPaths.observation('OBS-005', search)).toBe('/dev/reviews/observations/OBS-005?status=resubmitted')
    expect(reviewPreviewPaths.compare('OBS-005', search)).toBe('/dev/reviews/observations/OBS-005/compare?status=resubmitted')
  })
})
