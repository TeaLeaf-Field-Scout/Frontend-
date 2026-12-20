import { describe, expect, it } from 'vitest'
import { observationEvidencePath, reviewPreviewPaths } from '../dev/reviewPreviewPaths'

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

  it('preserves the allowlisted queue context without forwarding evidence or arbitrary return parameters', () => {
    const context = 'status=resubmitted&q=OBS-005+%2B%25&division=DIV-005&disease=DIS-001&worker=USR-009&source=independent&captured=all&sort=observation&direction=descending&page=2'
    const search = `?${context}&revision=wrong&returnTo=https%3A%2F%2Fexample.test`
    expect(reviewPreviewPaths.queue(search)).toBe(`/dev/reviews?${context}`)
    expect(reviewPreviewPaths.observation('OBS-005', search)).toBe(`/dev/reviews/observations/OBS-005?${context}`)
    expect(reviewPreviewPaths.compare('OBS-005', search)).toBe(`/dev/reviews/observations/OBS-005/compare?${context}`)
    expect(observationEvidencePath('OBS-005', 'REV 2+%', search)).toBe(`/dev/reviews/observations/OBS-005/evidence?${context}&revision=REV+2%2B%25`)
    expect(reviewPreviewPaths.queue('?status=unknown&q&sort=observation&direction=sideways&page=9007199254740992')).toBe('/dev/reviews')
    expect(reviewPreviewPaths.queue('?status=submitted&%73tatus=submitted&q=OBS-005&%71=%FF&page=2&page=3')).toBe('/dev/reviews')
  })

  it('encodes a diagnosis path and retains only a valid sent referral selection', () => {
    expect(reviewPreviewPaths.expertDiagnosis('REF #06', '?sent=REF-042&other=value'))
      .toBe('/dev/reviews/referrals/REF%20%2306/diagnosis?sent=REF-042')
    expect(reviewPreviewPaths.referrals('?sent=%20REF-042%20')).toBe('/dev/reviews/referrals')
  })
})

it('retains only unambiguous internal referral context parameters', () => {
  expect(reviewPreviewPaths.referrals('?sent=REF-042&selected=REF-023&returnTo=https://example.invalid')).toBe('/dev/reviews/referrals?sent=REF-042&selected=REF-023')
  expect(reviewPreviewPaths.referrals('?sent=REF-042&selected=REF-023&selected=REF-006')).toBe('/dev/reviews/referrals?sent=REF-042')
  expect(reviewPreviewPaths.referrals('?selected=..&sent=REF-042&sent=REF-023')).toBe('/dev/reviews/referrals')
  expect(reviewPreviewPaths.referrals('?sent=REF-042&selected=%FF')).toBe('/dev/reviews/referrals?sent=REF-042')
  expect(reviewPreviewPaths.referrals('?sent=REF-042&selected=REF-023&%73elected=REF-006')).toBe('/dev/reviews/referrals?sent=REF-042')
})
