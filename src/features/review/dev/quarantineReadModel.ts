import { assignmentStatuses, pairKey } from '../assignment/presentation/assignmentListModel'
import type { AssignmentReadFixture } from '../assignment/presentation/assignmentReadModel'
import type { DivisionQuarantine, ReviewWorkspace } from '../domain/models'
import { scopedDivisionOperations } from '../domain/rules'
import { quarantineAssignmentDetailPath, quarantineDetailPath } from './quarantinePreviewPaths'

export function resolveOperationalQuarantine(workspace: ReviewWorkspace, id: unknown) {
  if (!quarantineDetailPath(id)) return undefined
  return scopedDivisionOperations(workspace).records.find((record) => record.id === id)
}

export function quarantinePair(record: DivisionQuarantine) {
  return { estateId: record.estate.id, divisionId: record.division.id }
}

export function recordedQuarantineDiagnosis(record: DivisionQuarantine) {
  const diagnosis = record.diagnosis
  return diagnosis && diagnosis.estate?.id === record.estate.id && diagnosis.division?.id === record.division.id
    && diagnosis.observationId === record.observationId && diagnosis.referralId === record.referralId
    && diagnosis.caseId === record.caseId ? diagnosis : undefined
}

export function relatedQuarantineAssignments(workspace: ReviewWorkspace, quarantine: DivisionQuarantine, fixture: AssignmentReadFixture) {
  if (resolveOperationalQuarantine(workspace, quarantine.id) !== quarantine) return []
  const allLinks = workspace.divisionQuarantines.flatMap((record) => Array.isArray(record?.assignments) ? record.assignments : [])
  const pair = pairKey(quarantinePair(quarantine))
  return (Array.isArray(quarantine.assignments) ? quarantine.assignments : []).flatMap((summary) => {
    if (!summary || !quarantineAssignmentDetailPath(quarantine.id, summary.id)
      || allLinks.filter((link) => link?.id === summary.id).length !== 1) return []
    const matches = fixture.assignments.filter((record) => record.id === summary.id)
    if (matches.length > 1 || matches.some((record) => pairKey(record) !== pair
      || !fixture.scope.some((scope) => pairKey(scope) === pair))) return []
    const detail = matches[0]
    return [{ summary, detail: detail && Object.hasOwn(assignmentStatuses, detail.status) && detail.status === summary.status ? detail : undefined }]
  })
}
