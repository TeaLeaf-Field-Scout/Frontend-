import { useContext, useEffect, useMemo, useState } from 'react'
import type { CreatedQuarantineAssignment, FieldworkAssignmentState } from '../../domain/models'
import { ReviewContext } from '../../presentation/services/reviewServices'
import { pairKey } from '../presentation/assignmentListModel'
import type { AssignmentReadFixture, AssignmentReadRecord } from '../presentation/assignmentReadModel'

const QUARANTINE_INSPECTION_REQUIREMENTS = [
  { section: 'Observation details', fields: 'Observation date and time' },
  { section: 'Location', fields: 'Division, GPS coordinates and location accuracy' },
  { section: 'Disease and symptoms', fields: 'Suspected disease and observed symptoms' },
  { section: 'Severity', fields: 'Severity level' },
  { section: 'Leaf details', fields: 'Lesion colour and other observations' },
  { section: 'Evidence', fields: 'Tea leaf photographs' },
  { section: 'Additional details', fields: 'Observation notes' },
] as const

export function toAssignmentReadRecord(item: CreatedQuarantineAssignment): AssignmentReadRecord {
  return {
    id: item.id,
    estateId: item.estateId,
    divisionId: item.divisionId,
    title: item.title,
    kind: 'full',
    type: 'inspection',
    status: item.status,
    priority: item.priority,
    dueDate: item.dueDate,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt ?? null,
    cancelledAt: item.cancelledAt ?? null,
    acceptedAt: item.acceptedAt ?? null,
    submittedAt: item.submittedAt ?? null,
    completedAt: item.completedAt ?? null,
    version: item.version,
    observationIds: item.observationIds ?? [],
    quarantineId: item.quarantineId,
    worker: item.worker ?? undefined,
    instructions: [
      `Quarantine ${item.quarantineId} · Objective: ${item.objective}`,
      `Inspection focus: ${item.inspectionFocus} · Monitoring window: ${item.monitoringWindow}`,
      item.instructions,
    ].join('\n'),
    inspectionRequirements: QUARANTINE_INSPECTION_REQUIREMENTS,
    activity: item.activity,
  }
}

export function useLiveAssignmentFixture(
  base: AssignmentReadFixture,
  excludeRuntimeCancelledFromActiveList = false,
): {
  fixture: AssignmentReadFixture
  quarantineById: ReadonlyMap<string, CreatedQuarantineAssignment>
  refresh: () => void
} {
  const review = useContext(ReviewContext)
  const port = review?.port
  const [created, setCreated] = useState<CreatedQuarantineAssignment[]>([])
  const [fieldworkState, setFieldworkState] = useState<FieldworkAssignmentState>({
    overrides: [],
    historyEntries: [],
  })
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (!port) return
    const controller = new AbortController()
    if (port.getCreatedQuarantineAssignments) {
      void port.getCreatedQuarantineAssignments(controller.signal).then(
        (items) => {
          if (!controller.signal.aborted) setCreated(items)
        },
        () => {},
      )
    }
    if (port.getFieldworkAssignmentState) {
      void port.getFieldworkAssignmentState(controller.signal).then(
        (state) => {
          if (!controller.signal.aborted) setFieldworkState(state)
        },
        () => {},
      )
    }
    return () => controller.abort()
  }, [port, reloadTick])

  const computed = useMemo(() => {
    const quarantineById = new Map(created.map((item) => [item.id, item]))
    const overrideById = new Map(fieldworkState.overrides.map((item) => [item.id, item]))

    const scopeKeys = new Set(base.scope.map(pairKey))
    const extraScope = [...base.scope]
    const estateIds = new Set(base.estates.map(({ id }) => id))
    const extraEstates = [...base.estates]
    const divKeys = new Set(base.divisions.map(pairKey))
    const extraDivisions = [...base.divisions]

    for (const item of created) {
      const pair = { estateId: item.estateId, divisionId: item.divisionId }
      const key = pairKey(pair)
      if (!scopeKeys.has(key)) {
        scopeKeys.add(key)
        extraScope.push(pair)
      }
      if (!estateIds.has(item.estateId)) {
        estateIds.add(item.estateId)
        extraEstates.push({ id: item.estateId, name: item.estateName })
      }
      if (!divKeys.has(key)) {
        divKeys.add(key)
        extraDivisions.push({ ...pair, name: item.divisionName, operationalStatus: 'restricted' })
      }
    }

    const baseAssignments = base.assignments
      .map((row): AssignmentReadRecord => {
        const ov = overrideById.get(row.id)
        if (!ov) return row
        return {
          ...row,
          estateId: ov.estateId,
          divisionId: ov.divisionId,
          title: ov.title,
          instructions: ov.instructions,
          priority: ov.priority,
          dueDate: ov.dueDate,
          status: ov.status,
          worker: ov.worker ?? undefined,
          version: ov.version,
          updatedAt: ov.updatedAt,
          cancelledAt: ov.cancelledAt,
          taskCategoryId: ov.taskCategoryId ?? row.taskCategoryId,
          taskRequirements:
            row.type === 'task' && ov.taskInputs !== null
              ? {
                  ...row.taskRequirements,
                  inputs: ov.taskInputs.map((label) => {
                    const prev = row.taskRequirements?.inputs?.find((i) => i.label === label)
                    return prev ? { ...prev } : { label }
                  }),
                }
              : row.taskRequirements,
          activity: ov.activity,
        }
      })
      .filter((row) => !(excludeRuntimeCancelledFromActiveList && overrideById.get(row.id)?.status === 'cancelled'))

    const quarantineAssignments = created
      .filter((item) => !(excludeRuntimeCancelledFromActiveList && item.status === 'cancelled'))
      .map(toAssignmentReadRecord)

    return {
      quarantineById,
      fixture: {
        ...base,
        scope: extraScope,
        estates: extraEstates,
        divisions: extraDivisions,
        assignments: [...quarantineAssignments, ...baseAssignments],
        historyEntries: fieldworkState.historyEntries,
      },
    }
  }, [base, created, fieldworkState, excludeRuntimeCancelledFromActiveList])

  return {
    ...computed,
    refresh: () => setReloadTick((tick) => tick + 1),
  }
}
