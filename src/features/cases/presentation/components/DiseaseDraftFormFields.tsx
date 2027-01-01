import { useState, type ChangeEvent } from 'react'
import {
  Button,
  Checkbox,
  SelectField,
  TextAreaField,
  TextField,
} from '@/shared/components'
import type { DiseaseReferenceImage, DiseaseSymptom } from '../../domain/models'
import type { DiseaseCategory } from './diseaseMetadata'
import sharedStyles from './cases.module.css'

const SYMPTOM_ID_PREFIX = 'SYM-'
const SYMPTOM_ID_PAD_LENGTH = 3
const REF_IMAGE_PREFIX = 'REF-'
const IMAGE_ACCEPT_TYPES = 'image/*'

const CATEGORY_OPTIONS: readonly { value: DiseaseCategory; label: DiseaseCategory }[] = [
  { value: 'Fungal', label: 'Fungal' },
  { value: 'Algal', label: 'Algal' },
  { value: 'Bacterial', label: 'Bacterial' },
  { value: 'Nutrient', label: 'Nutrient' },
]

export interface DiseaseDraftFormFieldsProps {
  readonly name: string
  readonly onNameChange: (value: string) => void
  readonly pathogen: string
  readonly onPathogenChange: (value: string) => void
  readonly category: DiseaseCategory
  readonly onCategoryChange: (value: DiseaseCategory) => void
  readonly summary: string
  readonly onSummaryChange: (value: string) => void
  readonly diagnosticCriteria: string
  readonly onDiagnosticCriteriaChange: (value: string) => void
  readonly treatment: string
  readonly onTreatmentChange: (value: string) => void
  readonly availableSymptoms: readonly DiseaseSymptom[]
  readonly selectedSymptomIds: readonly string[]
  readonly onToggleSymptom: (symptomId: string) => void
  readonly onAddSymptom: (symptom: DiseaseSymptom) => void
  readonly referenceImages: readonly DiseaseReferenceImage[]
  readonly onReferenceImagesChange: (images: DiseaseReferenceImage[]) => void
  /** Only Disease Experts are allowed to upload reference images. */
  readonly canUploadReferenceImage?: boolean
}

/**
 * Shared form body for creating or editing a Disease Catalog draft.
 * Provides structured clinical inputs, checkbox symptom selection with inline creation,
 * and Disease Expert-only reference image upload.
 */
export function DiseaseDraftFormFields({
  name,
  onNameChange,
  pathogen,
  onPathogenChange,
  category,
  onCategoryChange,
  summary,
  onSummaryChange,
  diagnosticCriteria,
  onDiagnosticCriteriaChange,
  treatment,
  onTreatmentChange,
  availableSymptoms,
  selectedSymptomIds,
  onToggleSymptom,
  onAddSymptom,
  referenceImages,
  onReferenceImagesChange,
  canUploadReferenceImage = true,
}: DiseaseDraftFormFieldsProps) {
  const [newSymptomName, setNewSymptomName] = useState('')
  const [newSymptomDescription, setNewSymptomDescription] = useState('')

  function handleAddNewSymptom() {
    const trimmedName = newSymptomName.trim()
    if (!trimmedName) return

    const nextIndex = availableSymptoms.length + 1
    const generatedId = `${SYMPTOM_ID_PREFIX}${String(nextIndex).padStart(SYMPTOM_ID_PAD_LENGTH, '0')}`
    const uniqueId = availableSymptoms.some((item) => item.id === generatedId)
      ? `${SYMPTOM_ID_PREFIX}${Date.now().toString().slice(-4)}`
      : generatedId

    onAddSymptom({
      id: uniqueId,
      name: trimmedName,
      ...(newSymptomDescription.trim()
        ? { description: newSymptomDescription.trim() }
        : {}),
    })
    setNewSymptomName('')
    setNewSymptomDescription('')
  }

  function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      const uploaded: DiseaseReferenceImage = {
        id: `${REF_IMAGE_PREFIX}${Date.now()}`,
        url: reader.result,
        caption: file.name,
      }
      onReferenceImagesChange([uploaded, ...referenceImages])
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  function handleRemoveImage(imageId: string) {
    onReferenceImagesChange(referenceImages.filter((image) => image.id !== imageId))
  }

  return (
    <div className={sharedStyles.form}>
      <TextField
        label="Disease name"
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        required
      />

      <div className={sharedStyles.split}>
        <TextField
          label="Pathogen"
          value={pathogen}
          onChange={(event) => onPathogenChange(event.target.value)}
          placeholder="e.g., Exobasidium vexans"
        />

        <SelectField
          label="Category"
          value={category}
          onChange={(event) => onCategoryChange(event.target.value as DiseaseCategory)}
          options={[...CATEGORY_OPTIONS]}
        />
      </div>

      <TextAreaField
        label="Clinical summary"
        value={summary}
        onChange={(event) => onSummaryChange(event.target.value)}
        required
        rows={3}
      />

      <TextAreaField
        label="Diagnostic criteria"
        value={diagnosticCriteria}
        onChange={(event) => onDiagnosticCriteriaChange(event.target.value)}
        rows={2}
      />

      <TextAreaField
        label="Treatment"
        value={treatment}
        onChange={(event) => onTreatmentChange(event.target.value)}
        rows={2}
      />

      <div className={sharedStyles.stack}>
        <p className={sharedStyles.subheading}>Symptoms</p>
        {availableSymptoms.length === 0 ? (
          <p className={sharedStyles.note}>No symptoms available yet. Add one below.</p>
        ) : (
          <div className={sharedStyles.symptomGrid}>
            {availableSymptoms.map((symptom) => (
              <div key={symptom.id} className={sharedStyles.symptomItem}>
                <Checkbox
                  label={symptom.name}
                  description={symptom.description}
                  checked={selectedSymptomIds.includes(symptom.id)}
                  onChange={() => onToggleSymptom(symptom.id)}
                />
              </div>
            ))}
          </div>
        )}

        <div className={sharedStyles.inlineSymptomAdd}>
          <TextField
            label="New symptom name"
            value={newSymptomName}
            placeholder="e.g., Translucent leaf spots"
            onChange={(event) => setNewSymptomName(event.target.value)}
          />
          <TextField
            label="Description (optional)"
            value={newSymptomDescription}
            placeholder="Short clinical note"
            onChange={(event) => setNewSymptomDescription(event.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            icon="plus"
            disabled={!newSymptomName.trim()}
            onClick={handleAddNewSymptom}
          >
            Add symptom
          </Button>
        </div>
      </div>

      {canUploadReferenceImage && (
        <div className={sharedStyles.referenceUploadBox}>
          <p className={sharedStyles.subheading}>Reference image</p>
          <input
            type="file"
            accept={IMAGE_ACCEPT_TYPES}
            aria-label="Upload reference image"
            onChange={handleImageUpload}
          />
          {referenceImages.length > 0 && (
            <div className={sharedStyles.stack}>
              {referenceImages.map((image) => (
                <div key={image.id} className={sharedStyles.referenceImageFrame}>
                  <img
                    src={image.url}
                    alt={image.caption ?? 'Disease reference'}
                    className={sharedStyles.referenceImage}
                  />
                  <div className={sharedStyles.actionsInline}>
                    <span className={sharedStyles.caption}>{image.caption ?? image.id}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => handleRemoveImage(image.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
