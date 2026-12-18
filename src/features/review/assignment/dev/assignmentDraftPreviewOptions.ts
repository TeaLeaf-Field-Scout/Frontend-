import { assignmentDraftOptions, type AssignmentDraftOptionData } from '../presentation/assignmentDraftFormModel'
import { pairKey, type EstateDivisionPair } from '../presentation/assignmentListModel'

const ridge = { estateId: 'demo-hill', divisionId: 'ridge' }
const nursery = { estateId: 'demo-hill', divisionId: 'nursery' }
const valley = { estateId: 'demo-creek', divisionId: 'valley' }
const trial = { estateId: 'demo-creek', divisionId: 'trial' }
const crossed = { estateId: 'demo-hill', divisionId: 'valley' }
const outside = { estateId: 'draft-demo-outside', divisionId: 'boundary' }

// Explicit demonstration memberships. Assignment records and operational restrictions are
// deliberately absent from this dataset.
const optionData: AssignmentDraftOptionData = {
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

export const assignmentDraftPreviewOptions = assignmentDraftOptions(optionData)

export function assignmentDraftEditOptions(scope: readonly EstateDivisionPair[]) {
  const recordPairs = new Set(scope.map(pairKey))
  return assignmentDraftOptions({
    ...optionData,
    scope: optionData.scope.filter((pair) => recordPairs.has(pairKey(pair))),
  })
}
