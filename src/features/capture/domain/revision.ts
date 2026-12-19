/**
 * One submitted revision of a logical observation. Revisions are never changed: a
 * correction adds a new revision (OBSR-005-2) to the same Observation ID and the earlier
 * revisions stay available for reference.
 */
export interface ObservationRevision {
  id: string
  observationId: string
  number: number
  submittedAt: string
  submittedBy: { id: string; fullName: string }
  /** The correction request this revision answers; null for the original submission. */
  correctionId: string | null
  estate: string
  division: string
  gps: string
  suspectedDisease: string
  symptoms: string[]
  note: string | null
  photo: { imageId: string; altText: string } | null
}

/** A comparison can display snapshots whose version number was not supplied. */
export type ComparableRevision = Omit<ObservationRevision, 'number'> & { number?: number | null }

export interface RevisionDifference {
  field: string
  before: string
  after: string
  changed: boolean
}

const symptomsText = (symptoms: string[]) => symptoms.length ? symptoms.join(', ') : 'Not specified'

/** Compares recorded field values and evidence references. */
export function revisionDifferences(before: ComparableRevision, after: ComparableRevision): RevisionDifference[] {
  const fields: Array<[string, string, string]> = [
    ['Tea estate', before.estate, after.estate],
    ['Division', before.division, after.division],
    ['GPS location', before.gps, after.gps],
    ['Suspected disease', before.suspectedDisease, after.suspectedDisease],
    ['Symptoms', symptomsText(before.symptoms), symptomsText(after.symptoms)],
    ['Evidence reference', before.photo?.imageId ?? 'Not specified', after.photo?.imageId ?? 'Not specified'],
    ['Field notes', before.note ?? 'Not provided', after.note ?? 'Not provided'],
  ]
  return fields.map(([field, a, b]) => ({ field, before: a, after: b, changed: a !== b }))
}

export function changeSummary(before: ComparableRevision, after: ComparableRevision): string {
  const changed = revisionDifferences(before, after).filter((row) => row.changed).map((row) => row.field.toLowerCase())
  if (changed.length === 0) return 'No field changes'
  const fields = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(changed)
  return `${fields[0].toUpperCase()}${fields.slice(1)} updated`
}

export function hasRevisionNumber(number: ComparableRevision['number']): number is number {
  return typeof number === 'number' && Number.isSafeInteger(number) && number > 0
}

/** Only dated values with explicit precision and timezone are used to order submissions. */
export function submissionTime(submittedAt: string): number {
  const iso = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/
  if (!iso.test(submittedAt)) return NaN
  const day = submittedAt.slice(0, 10)
  const midnight = new Date(day)
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return NaN
  return Date.parse(submittedAt)
}

function orderBy(revisions: readonly ComparableRevision[], key: (revision: ComparableRevision) => number) {
  const values = revisions.map(key)
  if (!values.every(Number.isFinite) || new Set(values).size !== revisions.length) return null
  return [...revisions].sort((a, b) => key(a) - key(b))
}

/** Returns chronological display order when the available submission metadata agrees. */
export function orderSubmissions(revisions: readonly ComparableRevision[]): ComparableRevision[] | null {
  const byNumber = orderBy(revisions, ({ number }) => hasRevisionNumber(number) ? number : NaN)
  // Date-only records have only day precision. When mixed with timestamps, compare
  // their recorded calendar dates and leave same-day ties to reliable numbering.
  const hasDateOnly = revisions.some(({ submittedAt }) => submittedAt.length === 10)
  const byTime = orderBy(revisions, ({ submittedAt }) => {
    const time = submissionTime(submittedAt)
    return hasDateOnly && Number.isFinite(time) ? Date.parse(submittedAt.slice(0, 10)) : time
  })
  const datedNumbers = byTime?.flatMap(({ number }) => hasRevisionNumber(number) ? [number] : [])
  if (datedNumbers?.some((number, index) => index > 0 && number < datedNumbers[index - 1])) return null
  return byNumber ?? byTime
}
