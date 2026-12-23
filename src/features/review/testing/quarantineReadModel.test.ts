import { expect, it } from 'vitest'
import { assignmentWorkspace } from '../assignment/dev/assignmentPreviewWorkspace'
import { quarantineDetailPath, quarantineAssignmentDetailPath } from '../dev/quarantinePreviewPaths'
import { relatedQuarantineAssignments, resolveOperationalQuarantine, recordedQuarantineDiagnosis } from '../dev/quarantineReadModel'
import type { DivisionQuarantine, ReviewWorkspace } from '../domain/models'
import { dashboardWorkspace } from './dashboardWorkspace'

const estate = { id: 'demo-hill', name: 'Demo estate' }
const division = { id: 'ridge', estateId: estate.id, name: 'Demo division', operationalStatus: 'restricted' as const }
const summary = { id: 'ASG-A06-DEMO/inspection:ridge', title: 'Recorded inspection', status: 'draft', fieldWorker: null }
const record: DivisionQuarantine = { id: 'DQ-TEST', estate, division, observationId: 'OBS-TEST', caseId: null, referralId: null,
  disease: null, severity: null, reason: 'Recorded reason', policy: 'Restricted Operations', status: 'Active', operationalStatus: 'restricted',
  initiatedBy: 'Fixture actor', initiatedAt: '2026-12-12', release: null, assignments: [summary], history: [], diagnosis: null }
const workspace: ReviewWorkspace = { ...dashboardWorkspace, estates: [estate], divisions: [division], divisionQuarantines: [record] }

it('resolves a unique record in the exact scoped estate and division', () => {
  expect(resolveOperationalQuarantine(workspace, record.id)).toBe(record)
  expect(resolveOperationalQuarantine({ ...workspace, divisionQuarantines: [record, record] }, record.id)).toBeUndefined()
  expect(resolveOperationalQuarantine({ ...workspace, divisions: [{ ...division, estateId: 'different' }] }, record.id)).toBeUndefined()
  expect(resolveOperationalQuarantine(workspace, 'DQ-MISSING')).toBeUndefined()
  for (const id of ['.', '..', ' DQ-TEST ', 'DQ%2FTEST', 'DQ/TEST', 'DQ\nTEST']) expect(quarantineDetailPath(id)).toBeUndefined()
  expect(quarantineAssignmentDetailPath(record.id, summary.id)).toContain('%2Finspection%3Aridge')
})

it('links only recorded relationships, enriching unique exact-pair records and excluding crossed or ambiguous identities', () => {
  const linked = { ...record, assignments: [summary, { id: 'SUMMARY-ONLY', title: 'Summary', status: 'assigned', fieldWorker: null },
    { ...summary, id: 'ASG-A06-DEMO/task:valley' }, { ...summary, id: 'DUPLICATE' }, { ...summary, id: 'DUPLICATE' }] }
  const data = { ...workspace, divisionQuarantines: [linked] }
  const before = structuredClone(data)
  const result = relatedQuarantineAssignments(data, linked, assignmentWorkspace)
  expect(result.map(({ summary }) => summary.id)).toEqual([summary.id, 'SUMMARY-ONLY'])
  expect(result[0].detail?.activity).toEqual(['Synthetic inspection draft recorded.'])
  expect(result[1].detail).toBeUndefined()
  expect(data).toEqual(before)
  expect(relatedQuarantineAssignments({ ...workspace, divisionQuarantines: [record, { ...record, id: 'OTHER' }] }, record, assignmentWorkspace)).toEqual([])
  const duplicateSource = { ...assignmentWorkspace, assignments: [...assignmentWorkspace.assignments, result[0].detail!] }
  expect(relatedQuarantineAssignments(workspace, record, duplicateSource)).toEqual([])
  const noScope = { ...assignmentWorkspace, scope: [] }
  expect(relatedQuarantineAssignments(workspace, record, noScope)).toEqual([])
})

it('does not treat mismatched diagnosis guidance as quarantine context', () => {
  const diagnosis: NonNullable<DivisionQuarantine['diagnosis']> = {
    estate, division, observationId: record.observationId, referralId: 'REF-OTHER', caseId: null,
    expert: 'Fixture expert', diagnosedAt: '2026-12-12', caseStatus: 'Diagnosed', closedAt: null,
    disease: { id: 'DISEASE-TEST', name: 'Fixture disease' }, catalogVersion: null, severity: null,
    symptomsConfirmed: '', clinicalFindings: '', reasoning: '', recommendedAction: '', followUpDescription: '',
    monitoringWindow: 'Recorded monitoring window', inspectionFocus: 'Recorded inspection focus',
  }
  expect(recordedQuarantineDiagnosis({ ...record, diagnosis })).toBeUndefined()
  expect(recordedQuarantineDiagnosis({ ...record, referralId: diagnosis.referralId, diagnosis })).toBe(diagnosis)
})
