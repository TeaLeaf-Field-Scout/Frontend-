import type { AssignmentReadFixture } from '../presentation/assignmentReadModel'

const ridge = { estateId: 'demo-hill', divisionId: 'ridge' }
const valley = { estateId: 'demo-creek', divisionId: 'valley' }
const crossed = { estateId: ridge.estateId, divisionId: valley.divisionId }
const outside = { estateId: 'demo-outside', divisionId: 'boundary' }
const groupId = 'demo-drainage-group'

export const detailFixtureIds = {
  task: 'ASG-M02-DEMO/drainage:ridge',
  sibling: 'ASG-M02-DEMO/drainage:sibling',
  inspection: 'ASG-M02-DEMO/inspection:valley',
  summary: 'ASG-M02-DEMO/summary',
  recent: 'ASG-M02-DEMO/recent',
  older: 'ASG-M02-DEMO/older',
  missing: 'ASG-M02-DEMO/missing-time',
  cancelled: 'ASG-M02-DEMO/cancelled',
  crossed: 'ASG-M02-DEMO/crossed',
  outside: 'ASG-M02-DEMO/outside',
  inspectionDraft: 'ASG-A06-DEMO/inspection:ridge',
  taskDraft: 'ASG-A06-DEMO/task:valley',
} as const

export const assignmentReadFixture: AssignmentReadFixture = {
  scope: [ridge, valley],
  estates: [
    { id: ridge.estateId, name: 'Demo Hill Estate' },
    { id: valley.estateId, name: 'Demo Creek Estate' },
  ],
  divisions: [
    { ...ridge, name: 'Upper Ridge' },
    { ...valley, name: 'Lower Valley' },
    { ...crossed, name: 'Crossed Division' },
  ],
  referenceTime: new Date('2026-12-15T08:00:00Z'),
  assignments: [
    {
      ...ridge, id: detailFixtureIds.task, title: 'Clear the ridge drainage channels', kind: 'full',
      type: 'task', status: 'submitted', priority: 'High', groupId,
      worker: { id: 'demo-worker-alder', name: 'Demo Worker Alder' },
      instructions: 'Clear the drainage channels and record the length cleared.',
      createdAt: '2026-12-12', dueDate: '2026-12-17',
      acceptedAt: '2026-12-13T04:15:00Z', submittedAt: '2026-12-14T03:30:00Z',
      taskRequirements: {
        inputs: [
          { label: 'Length cleared (m)', required: true },
          { label: 'Damage found', required: false },
        ],
        photos: { level: 'required', minimum: 2 },
        completionNotes: 'required',
      },
      activity: ['Demo worker acknowledged the task.', 'Demo worker submitted the task record.'],
    },
    {
      ...ridge, id: detailFixtureIds.sibling, title: 'Clear the ridge drainage channels', kind: 'full',
      type: 'task', status: 'assigned', priority: 'Medium', dueDate: '2026-12-19', groupId,
      instructions: 'Clear the secondary ridge drainage channels and inspect outlets.',
      taskCategoryId: 'TPL-DRAIN',
      taskRequirements: {
        inputs: [{ label: 'Length cleared (m)', required: true }],
      },
      worker: { id: 'demo-worker-ash', name: 'Demo Worker Ash' },
      activity: ['Assigned to Demo Worker Ash before fieldwork started.'],
    },
    {
      ...valley, id: detailFixtureIds.inspection, title: 'Inspect valley leaves', kind: 'full',
      type: 'inspection', status: 'in_progress',
      inspectionRequirements: [
        { section: 'Observation details', fields: 'Observation date & time' },
        { section: 'Location', fields: 'Division, GPS coordinates, location accuracy' },
        { section: 'Disease details', fields: 'Suspected disease' },
        { section: 'Symptoms', fields: 'Observed symptoms' },
        { section: 'Severity', fields: 'Severity level' },
        { section: 'Leaf details', fields: 'Lesion colour, other description' },
        { section: 'Photos', fields: 'Multiple tea leaf photos' },
        { section: 'Additional details', fields: 'Observation notes' },
      ],
    },
    {
      ...ridge, id: detailFixtureIds.summary, title: 'Recorded summary', kind: 'summary',
      type: 'inspection', status: 'completed', priority: 'unknown', instructions: ' ',
      completedAt: 'invalid date', acceptedAt: '2026-02-30T10:15:00Z', dueDate: '2026-02-30',
    },
    {
      ...valley, id: detailFixtureIds.recent, title: 'Completed valley work', kind: 'full',
      type: 'task', status: 'completed', completedAt: '2026-12-15T09:00:00+05:30',
    },
    {
      ...ridge, id: detailFixtureIds.older, title: 'Earlier ridge work', kind: 'summary',
      type: 'task', status: 'completed', completedAt: '2026-12-14T08:00:00Z',
    },
    { ...ridge, id: detailFixtureIds.missing, title: 'Completion time unavailable', kind: 'summary', status: 'completed' },
    {
      ...ridge, id: detailFixtureIds.cancelled, title: 'Recorded cancellation', kind: 'full',
      type: 'inspection', status: 'cancelled', completedAt: '2026-12-01T10:00:00Z',
    },
    {
      ...crossed, id: detailFixtureIds.crossed, title: 'Crossed-pair work', status: 'completed', groupId,
      completedAt: '2026-12-15T07:00:00Z', activity: ['Crossed-pair activity'],
    },
    {
      ...outside, id: detailFixtureIds.outside, title: 'Out-of-scope work', status: 'completed', groupId,
      completedAt: '2026-12-15T06:00:00Z', activity: ['Out-of-scope activity'],
    },
    {
      ...ridge, id: detailFixtureIds.inspectionDraft, title: 'Inspect upper ridge leaves', kind: 'full',
      type: 'inspection', status: 'draft', priority: 'Medium', dueDate: '2026-12-21',
      instructions: 'Inspect the upper ridge leaves and describe any symptoms.',
      activity: ['Synthetic inspection draft recorded.'],
    },
    {
      ...valley, id: detailFixtureIds.taskDraft, title: 'Check the lower valley drains', kind: 'full',
      type: 'task', status: 'draft', priority: 'High', dueDate: '2026-12-22',
      instructions: 'Check the lower valley drains and record the sections cleared.',
      worker: { id: 'draft-demo-worker-sedge', name: 'Demo Worker Sedge' },
      taskCategoryId: 'TPL-DRAIN',
      taskRequirements: { inputs: [{ label: 'Sections cleared' }, { label: 'Blockage notes' }] },
      activity: ['Synthetic drainage draft recorded.'],
    },
  ],
}
