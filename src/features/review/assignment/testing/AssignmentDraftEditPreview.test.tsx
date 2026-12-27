import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AssignmentDraftEditPreviewPage } from '../dev/AssignmentDraftEditPreviewPage'
import { AssignmentDraftPreviewPage } from '../dev/AssignmentDraftPreviewPage'
import { AssignmentDetailsPreview } from '../dev/AssignmentPreviewPages'
import { assignmentDraftEditOptions } from '../dev/assignmentDraftPreviewOptions'
import {
  assignmentDetailPath, assignmentDraftEditPath, assignmentDraftPath, readAssignmentDraftEditIdentity,
} from '../dev/assignmentPreviewPaths'
import { assignmentDraftEditFields, assignmentEditFields } from '../presentation/assignmentDraftEditModel'
import type { AssignmentReadFixture, AssignmentReadRecord } from '../presentation/assignmentReadModel'
import { assignmentReadFixture as fixture, detailFixtureIds as ids } from './assignmentReadFixture'

const task = fixture.assignments.find((record) => record.id === ids.taskDraft)!
const inspection = fixture.assignments.find((record) => record.id === ids.inspectionDraft)!
const assignedTask = fixture.assignments.find((record) => record.id === ids.sibling)!
const taskPath = assignmentDraftEditPath(task.id)!
const inspectionPath = assignmentDraftEditPath(inspection.id)!
const assignedTaskPath = assignmentDraftEditPath(assignedTask.id)!
const options = assignmentDraftEditOptions(fixture.scope)

function mount(path = taskPath, data = fixture) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to={taskPath}>Open task draft</Link>
      <Link to={inspectionPath}>Open inspection draft</Link>
      <Routes>
        <Route path="/dev/reviews/assignments/draft/:assignmentId/edit" element={<AssignmentDraftEditPreviewPage fixture={data} />} />
        <Route path="/dev/reviews/assignments/draft/new" element={<AssignmentDraftPreviewPage />} />
        <Route path="/dev/reviews/assignments/:assignmentId" element={<AssignmentDetailsPreview fixture={data} />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('recorded draft and pre-work assigned edit fields and paths', () => {
  it('copies recorded fields for Draft and unstarted Assigned records without substituting template defaults', () => {
    expect(assignmentDraftEditFields(task, options)).toEqual({
      type: 'task', title: task.title, instructions: task.instructions, dueDate: task.dueDate, priority: 'High',
      estateId: task.estateId, divisionId: task.divisionId, workerId: task.worker?.id, category: 'TPL-DRAIN',
      inputs: [{ label: 'Sections cleared', key: 0 }, { label: 'Blockage notes', key: 1 }],
    })
    expect(assignmentEditFields(assignedTask, options)).toEqual({
      type: 'task', title: assignedTask.title, instructions: assignedTask.instructions, dueDate: assignedTask.dueDate,
      priority: 'Medium', estateId: assignedTask.estateId, divisionId: assignedTask.divisionId,
      workerId: assignedTask.worker?.id, category: 'TPL-DRAIN',
      inputs: [{ label: 'Length cleared (m)', key: 0 }],
    })
    expect(assignmentDraftEditFields(inspection, options)).toMatchObject({
      type: 'inspection', title: inspection.title, instructions: inspection.instructions, dueDate: inspection.dueDate,
      priority: 'Medium', estateId: inspection.estateId, divisionId: inspection.divisionId,
      workerId: '', category: '', inputs: [],
    })
    expect(assignmentDraftEditFields({ ...task, taskCategoryId: 'custom', taskRequirements: { inputs: [] } }, options))
      .toMatchObject({ category: 'custom', inputs: [] })
  })

  it.each([
    [{ type: undefined }],
    [{ instructions: null }],
    [{ dueDate: '2026-02-30' }],
    [{ priority: 'Unknown' }],
    [{ divisionId: 'ridge' }],
    [{ worker: { id: 'draft-demo-worker-alder' } }],
    [{ worker: { id: '' } }],
    [{ taskCategoryId: null }],
    [{ taskCategoryId: 'unknown-category' }],
    [{ taskRequirements: null }],
    [{ taskRequirements: { inputs: [{ label: ' ' }] } }],
    [{ taskRequirements: { inputs: [{ label: 'length' }, { label: 'LENGTH' }] } }],
  ] satisfies [Partial<AssignmentReadRecord>][])('rejects incomplete or invalid recorded values: %o', (patch) => {
    expect(assignmentEditFields({ ...task, ...patch }, options)).toBeNull()
  })

  it.each(['in_progress', 'submitted', 'completed', 'cancelled', 'reassigned'] as const)(
    'rejects post-start or terminal status %s even if the remaining fields are complete', (status) => {
      expect(assignmentEditFields({ ...task, status }, options)).toBeNull()
    },
  )

  it('rejects Assigned records once work has been accepted or observations submitted', () => {
    expect(assignmentEditFields({ ...assignedTask, acceptedAt: '2026-12-13T04:15:00Z' }, options)).toBeNull()
    expect(assignmentEditFields({ ...assignedTask, observationIds: ['OBS-014'] }, options)).toBeNull()
  })

  it('checks worker membership and the workspace intersection without changing create scope', () => {
    const restricted = assignmentDraftEditOptions([{
      estateId: inspection.estateId, divisionId: inspection.divisionId,
    }])
    expect(assignmentDraftEditFields(task, restricted)).toBeNull()
    expect(assignmentDraftEditFields(inspection, restricted)).not.toBeNull()
    expect(options.flatMap(({ divisions }) => divisions.map(({ value }) => value))).not.toContain('nursery')
  })

  it.each(['new', 'draft/new', 'draft/one/edit', 'edit', 'ASG-甲: one'])('keeps canonical opaque edit identity %s', (id) => {
    const path = assignmentDraftEditPath(id)!
    expect(readAssignmentDraftEditIdentity(path)).toBe(id)
    expect(path).not.toBe(assignmentDetailPath(id))
    expect(path).not.toBe(assignmentDraftPath)
    expect(readAssignmentDraftEditIdentity(path + '/')).toBeUndefined()
  })
})

describe('assignment edit preview', () => {
  it('offers Edit Assignment on eligible Draft and unstarted Assigned Details and retains the accepted History origin', async () => {
    const user = userEvent.setup()
    mount(assignmentDetailPath(task.id) + '?from=history')
    await user.click(screen.getByRole('link', { name: 'Edit Assignment' }))
    expect(screen.getByRole('heading', { name: 'Edit Assignment' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Assignment Details' })).toHaveAttribute('href', assignmentDetailPath(task.id) + '?from=history')
    await user.click(screen.getByRole('link', { name: 'Back to Assignment Details' }))
    expect(screen.getByRole('link', { name: 'Back to Decision History' })).toHaveAttribute('href', '/dev/reviews/history')
  })

  it('opens an unstarted Assigned record in Edit Assignment with required worker selection', () => {
    mount(assignedTaskPath)
    expect(screen.getByRole('heading', { name: 'Edit Assignment' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(assignedTask.title)
    expect(screen.getByRole('combobox', { name: 'Field worker' })).toHaveValue(assignedTask.worker?.id)
  })

  it.each([
    ['unknown', '/dev/reviews/assignments/draft/missing/edit', fixture],
    ['malformed escape', '/dev/reviews/assignments/draft/%ZZ/edit', fixture],
    ['encoded alias', '/dev/reviews/assignments/draft/%41SG-A06-DEMO%2Ftask%3Avalley/edit', fixture],
    ['Done (submitted)', assignmentDraftEditPath(ids.task)!, fixture],
    ['In progress', assignmentDraftEditPath(ids.inspection)!, fixture],
    ['Completed', assignmentDraftEditPath(ids.recent)!, fixture],
    ['ambiguous ID', taskPath, { ...fixture, assignments: [...fixture.assignments, task] }],
    ['crossed pair', taskPath, { ...fixture, assignments: [{ ...task, estateId: inspection.estateId }] }],
  ] satisfies [string, string, AssignmentReadFixture][])('masks the %s record on direct entry', (_label, path, data) => {
    mount(path, data)
    expect(screen.getByText('Assignment unavailable')).toBeVisible()
    expect(screen.getByText('This assignment could not be uniquely resolved in the demo scope.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Validate draft preview' })).not.toBeInTheDocument()
    expect(screen.queryByText(task.title)).not.toBeInTheDocument()
  })

  it('keeps a resolved incomplete Draft readable while withholding the edit form and entry', async () => {
    const user = userEvent.setup()
    mount(taskPath, { ...fixture, assignments: [{ ...task, taskCategoryId: undefined }] })
    expect(screen.getByText('Assignment data incomplete')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Validate draft preview' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back to Assignment Details' }))
    expect(screen.getByRole('heading', { name: new RegExp(task.title) })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit Assignment' })).not.toBeInTheDocument()
  })

  it('changes only local state, clears the worker on incompatible location changes, and resets across routes and remounts', async () => {
    const baseline = structuredClone(fixture)
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch')
    const storage = vi.spyOn(Storage.prototype, 'setItem')
    const view = mount()
    const title = () => screen.getByRole('textbox', { name: 'Title' })
    const select = (name: string) => screen.getByRole('combobox', { name })
    expect(title()).toHaveValue(task.title)
    expect(select('Assignment type')).toBeDisabled()
    expect(select('Task category')).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Task input 1 name' })).toHaveValue('Sections cleared')
    expect(select('Field worker (optional)')).toHaveValue(task.worker?.id)
    await user.selectOptions(select('Estate'), inspection.estateId)
    expect(select('Division')).toHaveValue('')
    expect(select('Field worker (optional)')).toHaveValue('')
    await user.selectOptions(select('Division'), inspection.divisionId)
    expect(select('Field worker (optional)')).toHaveTextContent('Demo Worker Alder')
    expect(select('Field worker (optional)')).not.toHaveTextContent('Demo Worker Sedge')
    await user.clear(title())
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(title()).toHaveFocus()
    expect(title()).toHaveAccessibleDescription('Enter a title.')
    await user.type(title(), 'Transient changes')
    await user.click(screen.getByRole('button', { name: 'Add task input' }))
    await user.type(screen.getByRole('textbox', { name: 'Task input 3 name' }), 'Work notes')
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(screen.getByRole('status')).toHaveTextContent('Preview validation passed. This form is temporary.')
    await user.click(screen.getByRole('link', { name: 'Open inspection draft' }))
    expect(title()).toHaveValue(inspection.title)
    expect(screen.getByRole('heading', { name: 'Inspection observation guidance' })).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Task category' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await user.click(screen.getByRole('link', { name: 'Open task draft' }))
    expect(title()).toHaveValue(task.title)
    expect(select('Estate')).toHaveValue(task.estateId)
    await user.type(title(), ' unsaved')
    view.unmount()
    mount()
    expect(title()).toHaveValue(task.title)
    expect(fixture).toEqual(baseline)
    expect(fetch).not.toHaveBeenCalled()
    expect(storage).not.toHaveBeenCalled()
  })

  it('preserves the empty and editable A05 create mode', () => {
    mount(assignmentDraftPath)
    expect(screen.getByRole('heading', { name: 'Assignment Draft Preview' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Assignment type' })).toBeEnabled()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('')
  })
})
