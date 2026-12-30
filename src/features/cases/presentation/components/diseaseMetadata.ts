import type { CatalogDiseaseDetail } from '../../domain/models'

export type DiseaseCategory = 'Fungal' | 'Algal' | 'Bacterial' | 'Nutrient'

export interface DiseaseMetadata {
  readonly pathogen: string
  readonly category: DiseaseCategory
  readonly diagnosticCriteria: string
  readonly treatmentGuidance: string
  readonly referenceCaption: string
}

const KNOWN_DISEASE_METADATA: Readonly<Record<string, DiseaseMetadata>> = {
  'blister blight': {
    pathogen: 'Exobasidium vexans',
    category: 'Fungal',
    diagnosticCriteria:
      'Concave upper leaf depression with corresponding white powdery convex lower-surface blister on 1st–3rd tender flush leaves.',
    treatmentGuidance:
      'Shorten plucking rounds to 5–7 days; apply copper oxychloride or hexaconazole spray across mist-prone upper terraces.',
    referenceCaption: 'Translucent spots maturing into white convex lower-lamina blisters.',
  },
  'grey blight': {
    pathogen: 'Pestalotiopsis theae',
    category: 'Fungal',
    diagnosticCriteria:
      'Ash-grey necrotic patches with dark brown concentric borders and minute black acervuli on mature maintenance foliage.',
    treatmentGuidance:
      'Improve bush sanitation, minimize mechanical plucking wounds, and apply approved carbendazim protective spray.',
    referenceCaption: 'Concentric ash-grey lesions with dark fruiting bodies on mature leaves.',
  },
  'brown blight': {
    pathogen: 'Colletotrichum camelliae',
    category: 'Fungal',
    diagnosticCriteria:
      'Water-soaked leaf margins turning dark chocolate-brown with irregular coalescing necrotic patches and shoot dieback.',
    treatmentGuidance:
      'Prune heavily infected shoots, regulate excess shade, and apply copper-based protective fungicide within 48 hours.',
    referenceCaption: 'Dark brown coalescing marginal lesions spreading inward from leaf tips.',
  },
  'algal leaf spot': {
    pathogen: 'Cephaleuros virescens',
    category: 'Algal',
    diagnosticCriteria:
      'Circular raised velvety orange-red algal discs on upper mature leaf surfaces accompanied by mild interveinal chlorosis.',
    treatmentGuidance:
      'Correct soil drainage and potash nutrition; apply 0.25% copper oxychloride spray during severe outbreaks.',
    referenceCaption: 'Velvety rust-orange algal thallus discs on mature upper epidermis.',
  },
  'red rust': {
    pathogen: 'Cephaleuros parasiticus',
    category: 'Algal',
    diagnosticCriteria:
      'Orange-red velvety fructifications on woody stems and petioles with chlorotic foliage and twig dieback.',
    treatmentGuidance:
      'Improve field drainage, apply balanced NPK fertilizer, and spray copper oxychloride during humid flush periods.',
    referenceCaption: 'Reddish-orange stem cankers and foliar patches on stressed tea bushes.',
  },
}

const DEFAULT_DISEASE_METADATA: DiseaseMetadata = {
  pathogen: 'Unspecified pathogen',
  category: 'Fungal',
  diagnosticCriteria: 'Compare observed lesion morphology and progression stage against active catalog symptoms.',
  treatmentGuidance: 'Follow approved Tea Research Institute integrated disease management guidelines.',
  referenceCaption: 'Botanical reference plate for clinical comparison.',
}

const ALGAL_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Cephaleuros spp.',
  category: 'Algal',
  diagnosticCriteria: 'Raised velvety orange-brown algal colonies on mature foliage or woody stems.',
  treatmentGuidance: 'Improve estate drainage, optimize potash nutrition, and apply approved copper spray.',
  referenceCaption: 'Algal colony reference plate.',
}

const BACTERIAL_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Bacterial pathogen',
  category: 'Bacterial',
  diagnosticCriteria: 'Water-soaked angular foliar lesions expanding rapidly under warm humid conditions.',
  treatmentGuidance: 'Isolate affected shoots, sanitize pruning tools, and apply approved bactericide guidance.',
  referenceCaption: 'Bacterial foliar lesion reference plate.',
}

const NUTRIENT_FALLBACK_METADATA: DiseaseMetadata = {
  pathogen: 'Abiotic / Nutrient',
  category: 'Nutrient',
  diagnosticCriteria: 'Uniform interveinal chlorosis or marginal scorching without fungal sporulation.',
  treatmentGuidance: 'Conduct soil pH and leaf tissue testing and apply targeted foliar nutrient correction.',
  referenceCaption: 'Abiotic nutrient deficiency reference plate.',
}

/**
 * Resolves botanical pathogen, category, diagnostic criteria, and treatment guidance
 * for a catalog disease entry using canonical tea disease mappings with summary fallbacks.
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
