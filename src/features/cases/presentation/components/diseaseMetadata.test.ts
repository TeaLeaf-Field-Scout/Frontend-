import { describe, expect, it } from 'vitest'
import type { CatalogDiseaseDetail } from '../../domain/models'
import { resolveDiseaseMetadata } from './diseaseMetadata'

function buildDisease(name: string, summary = ''): CatalogDiseaseDetail {
  return {
    id: 'DIS-001',
    code: 'DIS-001',
    name,
    status: 'active',
    symptoms: [],
    referenceImages: [],
    activeRevision: {
      revisionId: 'REV-1',
      versionNumber: 1,
      name,
      summary,
      symptoms: [],
      referenceImages: [],
      updatedAt: '2026-12-20T00:00:00.000Z',
      updatedBy: 'expert-01',
    },
  }
}

describe('resolveDiseaseMetadata', () => {
  it('resolves known canonical tea diseases', () => {
    expect(resolveDiseaseMetadata(buildDisease('Blister blight'))).toMatchObject({
      pathogen: 'Exobasidium vexans',
      category: 'Fungal',
    })

    expect(resolveDiseaseMetadata(buildDisease('Red rust stem blight'))).toMatchObject({
      pathogen: 'Cephaleuros parasiticus',
      category: 'Algal',
    })
  })

  it('infers category from clinical summary when disease name is unknown', () => {
    expect(
      resolveDiseaseMetadata(buildDisease('Custom spot', 'Caused by algal growth on leaves')),
    ).toMatchObject({
      pathogen: 'Cephaleuros spp.',
      category: 'Algal',
    })

    expect(
      resolveDiseaseMetadata(buildDisease('Leaf chlorosis', 'Nitrogen nutrient deficiency')),
    ).toMatchObject({
      pathogen: 'Abiotic / Nutrient',
      category: 'Nutrient',
    })
  })

  it('returns default metadata when no pattern matches', () => {
    expect(resolveDiseaseMetadata(buildDisease('Unknown leaf condition', 'Under study'))).toMatchObject({
      pathogen: 'Unspecified pathogen',
      category: 'Fungal',
    })
  })
})
