import type { DiseaseReferenceImage, DiseaseSymptom } from '../../domain/models'

const FIELD_SEPARATOR = '|'
const LINE_SEPARATOR = '\n'
const REF_IMAGE_TOKEN = 'REF'

/** Serializes disease symptoms into pipe-delimited lines for multiline form editing. */
export function serializeSymptoms(symptoms: readonly DiseaseSymptom[]): string {
  return symptoms
    .map((symptom) => `${symptom.id} ${FIELD_SEPARATOR} ${symptom.name} ${FIELD_SEPARATOR} ${symptom.description ?? ''}`)
    .join(LINE_SEPARATOR)
}

/** Parses pipe-delimited multiline input into structured `DiseaseSymptom` records. */
export function parseSymptoms(value: string): DiseaseSymptom[] {
  return value
    .split(LINE_SEPARATOR)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, name, description] = line.split(FIELD_SEPARATOR).map((part) => part.trim())
      return {
        id,
        name,
        ...(description ? { description } : {}),
      }
    })
}

/** Serializes disease reference images into pipe-delimited lines (`url | caption` or `id | url | caption`). */
export function serializeReferenceImages(
  images: readonly DiseaseReferenceImage[],
  includeId = false,
): string {
  return images
    .map((image) =>
      includeId
        ? `${image.id} ${FIELD_SEPARATOR} ${image.url} ${FIELD_SEPARATOR} ${image.caption ?? ''}`
        : `${image.url} ${FIELD_SEPARATOR} ${image.caption ?? ''}`,
    )
    .join(LINE_SEPARATOR)
}

/** Parses pipe-delimited multiline input into structured `DiseaseReferenceImage` records. */
export function parseReferenceImages(
  value: string,
  diseaseId: string,
  hasLeadingId = false,
): DiseaseReferenceImage[] {
  return value
    .split(LINE_SEPARATOR)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const parts = line.split(FIELD_SEPARATOR).map((part) => part.trim())
      if (hasLeadingId) {
        const [id, url, caption] = parts
        return {
          id: id || `${diseaseId}-${REF_IMAGE_TOKEN}-${index + 1}`,
          url,
          ...(caption ? { caption } : {}),
        }
      }
      const [url, caption] = parts
      return {
        id: `${diseaseId}-${REF_IMAGE_TOKEN}-${index + 1}`,
        url,
        ...(caption ? { caption } : {}),
      }
    })
}
