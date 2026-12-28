import { assignmentDraftOptions, type AssignmentDraftOptionData } from '../presentation/assignmentDraftFormModel'
import { pairKey, type EstateDivisionPair } from '../presentation/assignmentListModel'

const ridge = { estateId: 'demo-hill', divisionId: 'ridge' }
const nursery = { estateId: 'demo-hill', divisionId: 'nursery' }
const valley = { estateId: 'demo-creek', divisionId: 'valley' }
const trial = { estateId: 'demo-creek', divisionId: 'trial' }
const northRidge = { estateId: 'demo-north', divisionId: 'ridge' }
const southValley = { estateId: 'demo-south', divisionId: 'valley' }
const crossed = { estateId: 'demo-hill', divisionId: 'valley' }
const outside = { estateId: 'draft-demo-outside', divisionId: 'boundary' }

// Explicit demonstration memberships for the standalone draft create preview (A05).
const createOptionData: AssignmentDraftOptionData = {
  scope: [ridge, nursery, valley, trial],
  estates: [
    { id: ridge.estateId, label: 'Hill Estate' },
    { id: valley.estateId, label: 'Creek Estate' },
    { id: outside.estateId, label: 'Draft Demo Outside Estate' },
  ],
  divisions: [
    { ...ridge, label: 'Upper Ridge' }, { ...nursery, label: 'Nursery' },
    { ...valley, label: 'Creek Valley' }, { ...trial, label: 'Trial Plot' },
    { ...crossed, label: 'Draft Demo Crossed Division' }, { ...outside, label: 'Outside Boundary' },
  ],
  workers: [
    { id: 'draft-demo-worker-alder', label: 'Demo Worker Alder', memberships: [ridge] },
    { id: 'draft-demo-worker-fern', label: 'Demo Worker Fern', memberships: [nursery] },
    { id: 'draft-demo-worker-sedge', label: 'Demo Worker Sedge', memberships: [valley] },
    { id: 'draft-demo-worker-outside', label: 'Demo Outside Worker', memberships: [crossed, outside] },
  ],
}

// Extended option data for editing scoped Draft and Assigned records in the combined assignment workspace.
export const assignmentDraftOptionData: AssignmentDraftOptionData = {
  scope: [...createOptionData.scope, northRidge, southValley],
  estates: [
    ...createOptionData.estates,
    { id: northRidge.estateId, label: 'Demo North Estate' },
    { id: southValley.estateId, label: 'Demo South Estate' },
  ],
  divisions: [
    ...createOptionData.divisions,
    { ...northRidge, label: 'Upper Ridge' },
    { ...southValley, label: 'Lower Valley' },
  ],
  workers: [
    ...createOptionData.workers,
    { id: 'demo-worker-ash', label: 'Demo Worker Ash', memberships: [ridge] },
    { id: 'demo-amara', label: 'Amara Silva', memberships: [northRidge, southValley] },
    { id: 'demo-nimal', label: 'Nimal de Silva', memberships: [northRidge, southValley] },
  ],
}

export const assignmentDraftPreviewOptions = assignmentDraftOptions(createOptionData)

export function assignmentDraftEditOptions(scope: readonly EstateDivisionPair[]) {
  const recordPairs = new Set(scope.map(pairKey))
  return assignmentDraftOptions({
    ...assignmentDraftOptionData,
    scope: assignmentDraftOptionData.scope.filter((pair) => recordPairs.has(pairKey(pair))),
  })
}
