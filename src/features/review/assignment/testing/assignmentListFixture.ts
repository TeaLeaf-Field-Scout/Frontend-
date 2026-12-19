import type { AssignmentListFixture } from '../presentation/assignmentListModel'

const northRidge = { estateId: 'demo-north', divisionId: 'ridge' }
const southValley = { estateId: 'demo-south', divisionId: 'valley' }
const crossedPair = { estateId: northRidge.estateId, divisionId: southValley.divisionId }
const outside = { estateId: 'demo-outside', divisionId: 'boundary' }

const amara = { id: 'demo-amara', name: 'Amara Silva' }
const nimal = { id: 'demo-nimal', name: 'Nimal de Silva' }

export const assignmentListFixture: AssignmentListFixture = {
  scope: [northRidge, southValley],
  estates: [
    { id: northRidge.estateId, name: 'Demo North Estate' },
    { id: southValley.estateId, name: 'Demo South Estate' },
    { id: outside.estateId, name: 'Excluded Estate' },
  ],
  divisions: [
    { ...northRidge, name: 'Upper Ridge', operationalStatus: 'normal' },
    { ...southValley, name: 'Lower Valley', operationalStatus: 'restricted' },
    { ...crossedPair, name: 'Crossed Valley', operationalStatus: 'restricted' },
    { ...outside, name: 'Excluded Boundary', operationalStatus: 'restricted' },
  ],
  assignments: [
    { ...northRidge, id: 'DEMO-FIELDWORK:RIDGE-DRAFT', title: 'Inspect ridge drains', status: 'draft', dueDate: '2026-10-04' },
    { ...northRidge, id: 'DEMO-FIELDWORK:RIDGE-ASSIGNED', title: 'Clear ridge drains', status: 'assigned', type: 'task', worker: amara },
    { ...northRidge, id: 'DEMO-FIELDWORK:RIDGE-IN-PROGRESS', title: 'Inspect ridge tea leaves', status: 'in_progress', type: 'inspection', worker: nimal },
    { ...southValley, id: 'DEMO-FIELDWORK:VALLEY-DONE', title: 'Clear valley drains', status: 'submitted', type: 'task', worker: amara, dueDate: '2026-10-03T20:00:00Z' },
    { ...southValley, id: 'DEMO-FIELDWORK:VALLEY-COMPLETED', title: 'Inspect valley drains', status: 'completed', type: 'inspection', worker: nimal, dueDate: '2026-02-30' },
    { ...southValley, id: 'DEMO-FIELDWORK:VALLEY-CANCELLED', title: 'Clear valley paths', status: 'cancelled', type: 'task', worker: { id: 'demo-unnamed-worker', name: ' ' } },
    { ...northRidge, id: 'DEMO-FIELDWORK:RIDGE-REASSIGNED', title: 'Inspect ridge paths', status: 'reassigned', type: 'inspection' },
    { ...northRidge, id: 'DEMO-FIELDWORK:ARCHIVED', title: 'Archived fixture record', status: 'completed', archived: true },
    { ...crossedPair, id: 'DEMO-FIELDWORK:CROSSED', title: 'Crossed-pair fixture record', status: 'submitted', worker: { id: 'crossed', name: 'Crossed Worker' } },
    { ...outside, id: 'DEMO-FIELDWORK:EXCLUDED', title: 'Out-of-scope fixture record', status: 'cancelled', worker: { id: 'outside', name: 'Excluded Worker' } },
  ],
}
