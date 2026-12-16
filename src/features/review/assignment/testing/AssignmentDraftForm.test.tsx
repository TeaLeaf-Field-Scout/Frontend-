import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AssignmentDraftForm } from '../presentation/AssignmentDraftForm'
import {
  assignmentDraftOptions, initialDraftFields, validateAssignmentDraft, type AssignmentDraftOptionData,
} from '../presentation/assignmentDraftFormModel'

const first = { estateId: 'estate-a', divisionId: 'ridge' }
const second = { estateId: 'estate-b', divisionId: 'valley' }
const crossed = { estateId: 'estate-a', divisionId: 'valley' }
const noWorkers = { estateId: 'estate-a', divisionId: 'nursery' }
const emptyEstate = { estateId: 'estate-c', divisionId: 'missing' }
const duplicateDivision = { estateId: 'estate-a', divisionId: 'duplicate' }
const fixture: AssignmentDraftOptionData = {
  scope: [first, second, noWorkers, emptyEstate, duplicateDivision],
  estates: [
    { id: 'estate-a', label: 'Estate A' }, { id: 'estate-b', label: 'Estate B' },
    { id: 'estate-c', label: 'Estate C' }, { id: 'estate-x', label: 'Outside' },
  ],
  divisions: [
    { ...first, label: 'Ridge' }, { ...second, label: 'Valley' }, { ...crossed, label: 'Crossed' },
    { ...noWorkers, label: 'Nursery' }, { ...duplicateDivision, label: 'Duplicate' },
    { ...duplicateDivision, label: 'Duplicate again' },
    { estateId: 'estate-a', divisionId: '', label: 'Missing identity' },
  ],
  workers: [
    { id: 'alder', label: 'Alder', memberships: [first, second] },
    { id: 'sedge', label: 'Sedge', memberships: [second] },
    { id: 'outside', label: 'Outside Worker', memberships: [crossed] },
    { id: 'duplicate', label: 'Duplicate Worker', memberships: [first] },
    { id: 'duplicate', label: 'Duplicate Worker elsewhere', memberships: [second] },
    { id: '', label: 'Missing Worker', memberships: [first] },
  ],
}
const options = assignmentDraftOptions(fixture)

function renderForm(formOptions = options) {
  return render(<MemoryRouter><AssignmentDraftForm options={formOptions} returnPath="/assignments?q=ridge" /></MemoryRouter>)
}

const valid = {
  ...initialDraftFields, title: 'Check ridge', instructions: 'Record observations.', priority: 'Medium',
  dueDate: '2028-02-29', ...first,
}

describe('Assignment draft option and validation boundary', () => {
  it('projects only unique, named identities in exact pairs and handles missing divisions', () => {
    expect(options.map(({ value }) => value)).toEqual(['estate-a', 'estate-b', 'estate-c'])
    expect(options[0].divisions.map(({ value }) => value)).toEqual(['ridge', 'nursery'])
    expect(options[0].divisions[0].workers.map(({ value }) => value)).toEqual(['alder'])
    expect(options[1].divisions[0].workers.map(({ value }) => value)).toEqual(['alder', 'sedge'])
    expect(options[2].divisions).toEqual([])
    expect(assignmentDraftOptions({ ...fixture, estates: [...fixture.estates, fixture.estates[0]] })
      .some(({ value }) => value === first.estateId)).toBe(false)
    const missingDivisionId = { ...first, label: 'Missing division identity' }
    Reflect.deleteProperty(missingDivisionId, 'divisionId')
    expect(assignmentDraftOptions({ ...fixture, divisions: [...fixture.divisions, missingDivisionId] })).toEqual(options)
  })

  it('rejects crossed pairs, out-of-scope estates, foreign workers and a nonleap date', () => {
    expect(validateAssignmentDraft(valid, options)).toEqual({})
    expect(validateAssignmentDraft({ ...valid, ...crossed }, options)).toHaveProperty('divisionId')
    expect(validateAssignmentDraft({ ...valid, estateId: 'estate-x' }, options)).toHaveProperty('estateId')
    expect(validateAssignmentDraft({ ...valid, workerId: 'sedge' }, options)).toHaveProperty('workerId')
    expect(validateAssignmentDraft({ ...valid, workerId: 'duplicate' }, options)).toHaveProperty('workerId')
    expect(validateAssignmentDraft({ ...valid, dueDate: '2027-02-29', type: 'invalid', priority: 'Other' }, options))
      .toMatchObject({ dueDate: expect.any(String), type: expect.any(String), priority: expect.any(String) })
  })
})

describe('Assignment draft form preview', () => {
  it('presents informational Inspection topics and puts focus on the first invalid labeled field', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(screen.getByRole('heading', { name: 'Inspection observation guidance' })).toBeVisible()
    expect(screen.getByText('Division, GPS coordinates and location accuracy')).toBeVisible()
    expect(screen.getByText('Tea leaf photographs')).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Task category' })).not.toBeInTheDocument()
    const submit = screen.getByRole('button', { name: 'Validate draft preview' })
    submit.focus()
    await user.keyboard('{Enter}')
    const title = screen.getByRole('textbox', { name: 'Title' })
    expect(title).toHaveFocus()
    expect(title).toHaveAccessibleDescription('Enter a title.')
    expect(screen.getByRole('textbox', { name: 'Supervisor instructions' })).toHaveAccessibleDescription('Enter instructions.')
    expect(screen.getByLabelText(/^Due date/)).toHaveAccessibleDescription('Enter a valid due date.')
  })

  it('pre-fills source templates, allows local custom inputs, and drops incompatible content on changes', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Assignment type' }), 'task')
    const category = screen.getByRole('combobox', { name: 'Task category' })
    expect(within(category).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Select a task category', 'Fertilizer Application', 'Pruning', 'Weed Removal', 'Drainage Maintenance',
      'General Field Work', 'Custom Task',
    ])
    await user.selectOptions(category, 'TPL-FERT')
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Fertilizer Application')
    expect(screen.getByLabelText('Task input 1 name')).toHaveValue('Fertilizer product')
    await user.selectOptions(category, 'custom')
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('')
    expect(screen.queryByLabelText('Task input 1 name')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add task input' }))
    const input = screen.getByLabelText('Task input 1 name')
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(input).toHaveAccessibleDescription('Name each task input or remove it.')
    await user.type(input, 'Rows covered')
    await user.click(screen.getByRole('button', { name: 'Add task input' }))
    await user.type(screen.getByLabelText('Task input 2 name'), 'ROWS COVERED')
    expect(input).toHaveAccessibleDescription('Use a different name for each task input.')
    await user.click(screen.getByRole('button', { name: 'Remove task input 2' }))
    expect(input).not.toHaveAccessibleDescription()
    await user.selectOptions(category, 'TPL-DRAIN')
    expect(screen.getByLabelText('Task input 1 name')).toHaveValue('Drain length cleared (m)')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Assignment type' }), 'inspection')
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('')
    expect(screen.queryByLabelText('Task input 1 name')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Assignment type' }), 'task')
    expect(screen.getByRole('combobox', { name: 'Task category' })).toHaveValue('')
  })

  it('clears incompatible division and worker choices and explains unavailable options', async () => {
    const user = userEvent.setup()
    renderForm()
    const estate = screen.getByRole('combobox', { name: 'Estate' })
    const division = screen.getByRole('combobox', { name: 'Division' })
    const worker = screen.getByLabelText('Field worker (optional)')
    await user.selectOptions(estate, 'estate-a')
    expect(within(division).queryByRole('option', { name: 'Crossed' })).not.toBeInTheDocument()
    await user.selectOptions(division, 'ridge')
    await user.selectOptions(worker, 'alder')
    await user.selectOptions(division, 'nursery')
    expect(worker).toHaveValue('')
    expect(worker).toBeDisabled()
    expect(worker).toHaveAccessibleDescription('No synthetic workers are available for this estate and division.')
    await user.selectOptions(division, 'ridge')
    await user.selectOptions(worker, 'alder')
    await user.selectOptions(estate, 'estate-b')
    expect(division).toHaveValue('')
    expect(worker).toHaveValue('')
    await user.selectOptions(estate, 'estate-c')
    expect(division).toHaveAccessibleDescription('No divisions are available for this estate.')
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(division).toHaveAccessibleDescription('No divisions are available for this estate.')
  })

  it('validates an unassigned draft without touching fixtures, using storage or calling fetch', async () => {
    const user = userEvent.setup()
    const dataBefore = structuredClone(fixture)
    const optionsBefore = structuredClone(options)
    const fetch = vi.spyOn(globalThis, 'fetch')
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    const view = renderForm()
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Check ridge')
    await user.type(screen.getByRole('textbox', { name: 'Supervisor instructions' }), 'Record observations.')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Priority' }), 'Medium')
    await user.type(screen.getByLabelText(/^Due date/), '2028-02-29')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Estate' }), 'estate-a')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Division' }), 'ridge')
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(screen.getByRole('status')).toHaveTextContent('Preview validation passed. This form is temporary.')
    expect(fetch).not.toHaveBeenCalled()
    expect(writes).not.toHaveBeenCalled()
    expect(fixture).toEqual(dataBefore)
    expect(options).toEqual(optionsBefore)
    expect(screen.getByRole('link', { name: 'Return to Assignment List' })).toHaveAttribute('href', '/assignments?q=ridge')
    view.unmount()
    renderForm([])
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Estate' })).toHaveAccessibleDescription('No estates are available in this preview scope.')
    await user.click(screen.getByRole('button', { name: 'Validate draft preview' }))
    expect(screen.getByRole('combobox', { name: 'Estate' })).toHaveAccessibleDescription('No estates are available in this preview scope.')
  })
})
