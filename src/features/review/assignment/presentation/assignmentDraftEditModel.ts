import {
  validateAssignmentDraft, type AssignmentDraftFields, type AssignmentDraftOptions,
} from './assignmentDraftFormModel'
import type { AssignmentReadRecord } from './assignmentReadModel'

export function assignmentDraftEditFields(
  record: AssignmentReadRecord,
  options: AssignmentDraftOptions,
): AssignmentDraftFields | null {
  if (record.status !== 'draft' || (record.type !== 'inspection' && record.type !== 'task')) return null
  if (typeof record.title !== 'string' || typeof record.instructions !== 'string'
    || typeof record.priority !== 'string' || typeof record.dueDate !== 'string') return null

  const workerId = record.worker?.id
  if (record.worker != null && (typeof workerId !== 'string' || !workerId.trim())) return null

  const recordedInputs = record.type === 'task' ? record.taskRequirements?.inputs : []
  if (!Array.isArray(recordedInputs) || recordedInputs.some((input) => typeof input?.label !== 'string')) return null

  const fields: AssignmentDraftFields = {
    type: record.type,
    title: record.title,
    instructions: record.instructions,
    estateId: record.estateId,
    divisionId: record.divisionId,
    workerId: workerId ?? '',
    priority: record.priority,
    dueDate: record.dueDate,
    category: record.type === 'task' ? record.taskCategoryId ?? '' : '',
    inputs: recordedInputs.map(({ label }, key) => ({ key, label })),
  }
  return Object.keys(validateAssignmentDraft(fields, options)).length === 0 ? fields : null
}
