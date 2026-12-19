import type { SelectOption } from '@/shared/components'
import { pairKey, type EstateDivisionPair } from './assignmentListModel'

interface NamedOption {
  id: string
  label: string
}

export interface AssignmentDraftOptionData {
  scope: readonly EstateDivisionPair[]
  estates: readonly NamedOption[]
  divisions: readonly (EstateDivisionPair & { label: string })[]
  workers: readonly (NamedOption & { memberships: readonly EstateDivisionPair[] })[]
}

interface DraftDivision extends SelectOption {
  workers: readonly SelectOption[]
}

interface DraftEstate extends SelectOption {
  divisions: readonly DraftDivision[]
}

export type AssignmentDraftOptions = readonly DraftEstate[]

function isOptionIdentity(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim()
}

function uniqueOptions<T>(items: readonly T[], getKey: (item: T) => string): T[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    const key = getKey(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return items.filter((item) => {
    const key = getKey(item)
    return isOptionIdentity(key) && counts.get(key) === 1
  })
}

export function assignmentDraftOptions(data: AssignmentDraftOptionData): AssignmentDraftOptions {
  const scope = new Set(data.scope.map(pairKey))
  const workers = uniqueOptions(data.workers, (worker) => worker.id)
  const divisions = uniqueOptions(data.divisions, (division) => pairKey(division)).filter(
    (division) => isOptionIdentity(division.estateId) && isOptionIdentity(division.divisionId) && scope.has(pairKey(division)),
  )

  return uniqueOptions(data.estates, (estate) => estate.id).map((estate) => ({
    value: estate.id,
    label: estate.label.trim() || estate.id,
    divisions: divisions.filter((division) => division.estateId === estate.id).map((division) => ({
      value: division.divisionId,
      label: division.label.trim() || division.divisionId,
      workers: workers.filter((worker) => worker.memberships.some((pair) => pairKey(pair) === pairKey(division))).map((worker) => ({
        value: worker.id,
        label: worker.label.trim() || worker.id,
      })),
    })),
  })).filter((estate) => data.scope.some((pair) => pair.estateId === estate.value))
}

export const draftTypes = [{ value: 'inspection', label: 'Inspection' }, { value: 'task', label: 'Task' }] as const
export const draftPriorities = ['Low', 'Medium', 'High'].map((value) => ({ value, label: value }))

export const inspectionTopics = [
  { label: 'Observation details', value: 'Observation date and time' },
  { label: 'Location', value: 'Division, GPS coordinates and location accuracy' },
  { label: 'Disease and symptoms', value: 'Suspected disease and observed symptoms' },
  { label: 'Severity', value: 'Severity level' },
  { label: 'Leaf details', value: 'Lesion colour and other observations' },
  { label: 'Evidence', value: 'Tea leaf photographs' },
  { label: 'Additional details', value: 'Observation notes' },
] as const

// Template labels and instructions come from the legacy Assignment form. Photos and completion
// notes remain guidance for a future workflow rather than draft validation rules.
export const taskCategories = [
  { value: 'TPL-FERT', label: 'Fertilizer Application',
    instructions: 'Apply the scheduled fertilizer to the selected division. Record the product, quantity and area covered.',
    inputs: ['Fertilizer product', 'Quantity applied (kg)', 'Area covered (ha)'] },
  { value: 'TPL-PRUNE', label: 'Pruning',
    instructions: 'Prune the scheduled sections of the division to the agreed height and record the rows completed.',
    inputs: ['Rows completed'] },
  { value: 'TPL-WEED', label: 'Weed Removal',
    instructions: 'Remove weeds from the scheduled sections of the division and record the method used.',
    inputs: ['Method used', 'Area cleared (ha)'] },
  { value: 'TPL-DRAIN', label: 'Drainage Maintenance',
    instructions: 'Clear and check the drains in the division. Report blocked or damaged sections.',
    inputs: ['Drain length cleared (m)', 'Damage found'] },
  { value: 'TPL-GEN', label: 'General Field Work',
    instructions: 'Carry out the described field work in the division and record what was done.',
    inputs: ['Work completed'] },
  { value: 'custom', label: 'Custom Task', instructions: '', inputs: [] },
] as const

export interface DraftTaskInput {
  key: number
  label: string
}

export interface AssignmentDraftFields {
  type: string
  title: string
  instructions: string
  estateId: string
  divisionId: string
  workerId: string
  priority: string
  dueDate: string
  category: string
  inputs: DraftTaskInput[]
}

export const initialDraftFields: AssignmentDraftFields = {
  type: 'inspection', title: '', instructions: '', estateId: '', divisionId: '',
  workerId: '', priority: '', dueDate: '', category: '', inputs: [],
}

export function selectedDraftScope(options: AssignmentDraftOptions, fields: AssignmentDraftFields) {
  const estate = options.find((option) => option.value === fields.estateId)
  const division = estate?.divisions.find((option) => option.value === fields.divisionId)
  return { estate, division }
}

export function validateAssignmentDraft(fields: AssignmentDraftFields, options: AssignmentDraftOptions) {
  const errors: Partial<Record<keyof AssignmentDraftFields, string>> = {}
  const { estate, division } = selectedDraftScope(options, fields)
  if (!draftTypes.some(({ value }) => value === fields.type)) errors.type = 'Choose Inspection or Task.'
  if (!fields.title.trim()) errors.title = 'Enter a title.'
  if (!fields.instructions.trim()) errors.instructions = 'Enter instructions.'
  if (!estate) errors.estateId = options.length ? 'Choose an available estate.' : 'No estates are available in this preview scope.'
  if (!division) errors.divisionId = estate && estate.divisions.length === 0
    ? 'No divisions are available for this estate.'
    : 'Choose a division in the selected estate.'
  if (fields.workerId && !division?.workers.some(({ value }) => value === fields.workerId)) {
    errors.workerId = 'Choose a worker in the selected estate and division, or leave the worker unassigned.'
  }
  if (!draftPriorities.some(({ value }) => value === fields.priority)) errors.priority = 'Choose a priority.'
  const date = new Date(`${fields.dueDate}T00:00:00Z`)
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(fields.dueDate) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== fields.dueDate) errors.dueDate = 'Enter a valid due date.'
  if (fields.type === 'task') {
    if (!taskCategories.some(({ value }) => value === fields.category)) errors.category = 'Choose a task category.'
    const inputs = fields.inputs.map(({ label }) => label.trim().toLowerCase())
    if (inputs.some((label) => !label)) errors.inputs = 'Name each task input or remove it.'
    else if (new Set(inputs).size !== inputs.length) errors.inputs = 'Use a different name for each task input.'
  }
  return errors
}
