import type { CatalogDiseaseDetail } from '../../domain/models'

export type DiseaseCategory = 'Fungal' | 'Algal' | 'Bacterial' | 'Nutrient'

export interface DiseaseMetadata {
  readonly pathogen: string
  readonly category: DiseaseCategory
}

const KNOWN_DISEASE_METADATA: Readonly<Record<string, DiseaseMetadata>> = {
  'blister blight': { pathogen: 'Exobasidium vexans', category: 'Fungal' },
  'grey blight': { pathogen: 'Pestalotiopsis theae', category: 'Fungal' },
  'brown blight': { pathogen: 'Colletotrichum camelliae', category: 'Fungal' },
  'algal leaf spot': { pathogen: 'Cephaleuros virescens', category: 'Algal' },
  'red rust': { pathogen: 'Cephaleuros parasiticus', category: 'Algal' },
}

const DEFAULT_DISEASE_METADATA: DiseaseMetadata = {
  pathogen: 'Unspecified pathogen',
  category: 'Fungal',
}

const ALGAL_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Cephaleuros spp.',
  category: 'Algal',
}

const BACTERIAL_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Bacterial pathogen',
  category: 'Bacterial',
}

const NUTRIENT_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Abiotic / Nutrient',
  category: 'Nutrient',
}

/**
 * Resolves botanical pathogen and category metadata for a catalog disease entry
 * using canonical tea disease mappings with clinical summary fallbacks.
 */
export function resolveDiseaseMetadata(disease: CatalogDiseaseDetail): DiseaseMetadata {
  const normalizedName = disease.name.trim().toLowerCase()

  for (const [key, metadata] of Object.entries(KNOWN_DISEASE_METADATA)) {
    if (normalizedName.includes(key)) {
      return metadata
    }
  }

  const normalizedSummary = disease.activeRevision.summary.toLowerCase()
  if (normalizedSummary.includes('alga')) return ALGAL_FALLBACK_METADATA
  if (normalizedSummary.includes('bacter')) return BACTERIAL_FALLBACK_METADATA
  if (normalizedSummary.includes('deficien') || normalizedSummary.includes('nutrient')) {
    return NUTRIENT_FALLBACK_METADATA
  }

  return DEFAULT_DISEASE_METADATA
}
