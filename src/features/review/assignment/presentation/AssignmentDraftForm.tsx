import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  Button, ButtonLink, Card, DescriptionList, SelectField, TextAreaField, TextField,
} from '@/shared/components'
import {
  draftPriorities, draftTypes, initialDraftFields, inspectionTopics, selectedDraftScope,
  taskCategories, validateAssignmentDraft, type AssignmentDraftFields, type AssignmentDraftOptions,
} from './assignmentDraftFormModel'
import styles from './AssignmentDraftForm.module.css'

type AssignmentDraftFormProps = {
  options: AssignmentDraftOptions
  returnPath: string
} & ({ mode?: 'create'; initialFields?: never } | { mode: 'edit'; initialFields: AssignmentDraftFields })

export function AssignmentDraftForm({ options, returnPath, mode = 'create', initialFields = initialDraftFields }: AssignmentDraftFormProps) {
  const editing = mode === 'edit'
  const [fields, setFields] = useState(initialFields)
  const [validation, setValidation] = useState<{ firstInvalid?: string }>()
  const form = useRef<HTMLFormElement>(null)
  const nextInputKey = useRef(initialFields.inputs.reduce((next, { key }) => Math.max(next, key + 1), 0))
  const inputErrorId = useId()
  const errors = validation?.firstInvalid ? validateAssignmentDraft(fields, options) : {}
  const { estate, division } = selectedDraftScope(options, fields)
  const divisions = estate?.divisions ?? []
  const workers = division?.workers ?? []

  useEffect(() => {
    const firstInvalid = validation?.firstInvalid
    if (firstInvalid) form.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]:not(:disabled)`)?.focus()
  }, [validation])

  function update(values: Partial<AssignmentDraftFields>) {
    setFields((previous) => ({ ...previous, ...values }))
    if (validation && !validation.firstInvalid) setValidation(undefined)
  }

  function chooseCategory(category: string) {
    const selected = taskCategories.find(({ value }) => value === category)
    const inputs = selected?.inputs.map((label) => ({ key: nextInputKey.current++, label })) ?? []
    update({ category, title: category === 'custom' ? '' : selected?.label ?? '',
      instructions: selected?.instructions ?? '', inputs })
  }

  function chooseDivision(divisionId: string) {
    const nextDivision = divisions.find(({ value }) => value === divisionId)
    const workerId = nextDivision?.workers.some(({ value }) => value === fields.workerId) ? fields.workerId : ''
    update({ divisionId, workerId })
  }

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems = validateAssignmentDraft(fields, options)
    const control = Array.from(event.currentTarget.elements).find((item) =>
      (item instanceof HTMLInputElement || item instanceof HTMLSelectElement || item instanceof HTMLTextAreaElement)
      && !item.disabled && problems[item.name as keyof AssignmentDraftFields],
    )
    setValidation({ firstInvalid: control?.getAttribute('name') ?? (Object.keys(problems).length > 0 ? 'estateId' : undefined) })
  }

  return (
    <form ref={form} className={styles.form} noValidate autoComplete="off" onSubmit={validate}>
      <p className={styles.note}>Draft inputs are temporary. Validation does not save, update or dispatch assignments.</p>
      <Card title="Assignment details">
        <div className={styles.fields}>
          <div className={styles.grid}>
            <SelectField name="type" label="Assignment type" required options={draftTypes} value={fields.type} error={errors.type} disabled={editing}
              onChange={(event) => update({ type: event.target.value, category: '', inputs: [], title: '', instructions: '' })} />
            {fields.type === 'task' && <SelectField name="category" label="Task category" required options={taskCategories}
              placeholder="Select a task category" value={fields.category} error={errors.category} disabled={editing}
              onChange={(event) => chooseCategory(event.target.value)} />}
          </div>
          <TextField name="title" label="Title" required value={fields.title} error={errors.title}
            onChange={(event) => update({ title: event.target.value })} />
          <TextAreaField name="instructions" label="Supervisor instructions" required value={fields.instructions} error={errors.instructions}
            onChange={(event) => update({ instructions: event.target.value })} />
          <div className={styles.grid}>
            <SelectField name="priority" label="Priority" required options={draftPriorities} placeholder="Select a priority"
              value={fields.priority} error={errors.priority} onChange={(event) => update({ priority: event.target.value })} />
            <TextField name="dueDate" label="Due date" type="date" required value={fields.dueDate} error={errors.dueDate}
              onChange={(event) => update({ dueDate: event.target.value })} />
          </div>
        </div>
      </Card>
      <Card title="Location and worker">
        <div className={styles.fields}>
          <div className={styles.grid}>
            <SelectField name="estateId" label="Estate" required options={options} placeholder="Select an estate"
              value={fields.estateId} error={errors.estateId}
              hint={options.length ? undefined : 'No estates are available in this preview scope.'}
              onChange={(event) => update({ estateId: event.target.value, divisionId: '', workerId: '' })} />
            <SelectField name="divisionId" label="Division" required options={divisions} placeholder="Select a division"
              value={fields.divisionId} error={errors.divisionId} disabled={divisions.length === 0}
              hint={!estate ? 'Select an estate first.' : divisions.length === 0 ? 'No divisions are available for this estate.' : undefined}
              onChange={(event) => chooseDivision(event.target.value)} />
            <SelectField name="workerId" label="Field worker (optional)" options={[{ value: '', label: 'Unassigned' }, ...workers]}
              value={fields.workerId} error={errors.workerId} disabled={workers.length === 0}
              hint={!division ? 'Select a division first.' : workers.length === 0
                ? 'No synthetic workers are available for this estate and division.'
                : 'These options use synthetic memberships.'}
              onChange={(event) => update({ workerId: event.target.value })} />
          </div>
        </div>
      </Card>
      {fields.type === 'inspection' ? (
        <Card title="Inspection observation guidance">
          <p className={styles.note}>These topics describe the field worker’s observation form. Preview validation only checks this Assignment form.</p>
          <DescriptionList items={inspectionTopics} />
        </Card>
      ) : (
        <Card title="Task requirements">
          <div className={styles.fields}>
            {fields.category && (
              <fieldset className={styles.inputs} aria-describedby={errors.inputs ? inputErrorId : undefined}>
                <legend>Task inputs</legend>
                {fields.inputs.map((input, index) => (
                  <div className={styles.inputRow} key={input.key}>
                    <TextField name="inputs" label={`Task input ${index + 1} name`} value={input.label}
                      error={index === 0 ? errors.inputs : undefined}
                      onChange={(event) => update({ inputs: fields.inputs.map((row) =>
                        row.key === input.key ? { ...row, label: event.target.value } : row) })} />
                    <Button type="button" variant="ghost" aria-label={`Remove task input ${index + 1}`}
                      onClick={() => update({ inputs: fields.inputs.filter((row) => row.key !== input.key) })}>Remove</Button>
                  </div>
                ))}
                <Button type="button" variant="secondary" icon="plus" onClick={() => {
                  const key = nextInputKey.current++
                  update({ inputs: [...fields.inputs, { key, label: '' }] })
                }}>Add task input</Button>
                {errors.inputs && <span id={inputErrorId} className="tl-visually-hidden">{errors.inputs}</span>}
              </fieldset>
            )}
            <p className={styles.note}>Photo and completion-note requirements will be confirmed separately.</p>
          </div>
        </Card>
      )}
      <div className={styles.actions}>
        <Button type="submit">Validate draft preview</Button>
        <ButtonLink to={returnPath} variant="secondary">
          {editing ? 'Discard changes and return to Assignment Details' : 'Return to Assignment List'}
        </ButtonLink>
      </div>
      <div role="status">
        {validation && !validation.firstInvalid && 'Preview validation passed. This form is temporary.'}
      </div>
    </form>
  )
}
