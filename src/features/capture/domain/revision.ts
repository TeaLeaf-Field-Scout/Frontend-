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
