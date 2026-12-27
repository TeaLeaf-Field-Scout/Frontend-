/** REV-04 Verification checklist. Item 4 interpolates the observation's GPS accuracy. */
export const VERIFICATION_CHECKLIST = [
  { id: 'image', label: () => 'Evidence image is clear and shows the leaf symptoms' },
  { id: 'location', label: () => 'Location is inside the assigned division' },
  { id: 'symptoms', label: () => 'Symptoms match the suspected disease' },
  { id: 'gps', label: (accuracyM: number) => `GPS accuracy (±${accuracyM} m) is acceptable for this division`, hint: 'Review the accuracy band before accepting' },
] as const

/**
 * Flag reason catalogue:
 * - "Image quality issue" is the reason shown in the approved REV-05 screen.
 * - The remaining reasons are development-fixture extensions (no live backend reason-code enum
 *   is approved; the live `/v1/reviews/:id/flag` contract accepts free-text `reason` only).
 */
export const FLAG_REASONS = [
  'Image quality issue',
  'Insufficient evidence',
  'Incorrect disease identification',
  'Incorrect severity assessment',
  'Incorrect location information',
  'Inconsistent observation details',
  'Suspected duplicate observation',
  'Other',
] as const

export type FlagReason = (typeof FLAG_REASONS)[number]

export const FLAG_CATEGORIES = [
  'Evidence',
  'Diagnosis',
  'Location',
  'Observation quality',
  'Other',
] as const

export type FlagCategory = (typeof FLAG_CATEGORIES)[number]

export const FLAG_REASON_CATEGORY: Record<FlagReason, FlagCategory> = {
  'Image quality issue': 'Evidence',
  'Insufficient evidence': 'Evidence',
  'Incorrect disease identification': 'Diagnosis',
  'Incorrect severity assessment': 'Diagnosis',
  'Incorrect location information': 'Location',
  'Inconsistent observation details': 'Observation quality',
  'Suspected duplicate observation': 'Observation quality',
  Other: 'Other',
}

export function defaultFlagCategory(reason: string): FlagCategory {
  return Object.hasOwn(FLAG_REASON_CATEGORY, reason)
    ? FLAG_REASON_CATEGORY[reason as FlagReason]
    : FLAG_CATEGORIES[0]
}

export const REJECTION_REASONS = ['Evidence still unclear'] as const
