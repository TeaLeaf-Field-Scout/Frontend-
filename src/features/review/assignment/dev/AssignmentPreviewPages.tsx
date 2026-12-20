import { useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { ButtonLink } from '@/shared/components'
import { historyPath } from '../../dev/reviewPreviewPaths'
import { IdLink } from '../../presentation/components/parts'
import { DecisionHistoryPage } from '../../presentation/pages/DecisionHistoryPage'
import { AssignmentDetails } from '../presentation/AssignmentDetails'
import { assignmentDraftEditFields } from '../presentation/assignmentDraftEditModel'
import { AssignmentHistory } from '../presentation/AssignmentHistory'
import { AssignmentList } from '../presentation/AssignmentList'
import type { AssignmentListFilters } from '../presentation/assignmentListModel'
import { scopedAssignmentIdentityIndex, type AssignmentReadFixture } from '../presentation/assignmentReadModel'
import { assignmentDraftEditOptions } from './assignmentDraftPreviewOptions'
import { assignmentDetailsSearch, assignmentFilterSearch, assignmentHistoryOrigin, assignmentReturnLink, readAssignmentFilters, showsAssignmentHistory } from './assignmentPreviewContext'
import { assignmentDetailPath, assignmentDraftEditPath, assignmentDraftPath, assignmentHistoryPath, readAssignmentRouteIdentity } from './assignmentPreviewPaths'
import { assignmentWorkspace } from './assignmentPreviewWorkspace'

export function AssignmentListPreview({ fixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture }) {
  const { search, key } = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const [pending, setPending] = useState<{ key: string; filters?: AssignmentListFilters }>({ key })
  let draft = pending.filters
  if (key !== pending.key) {
    // Keep the latest keystrokes while intermediate replacements commit. POP restores its own URL.
    if (navigationType !== 'REPLACE' || (draft && assignmentFilterSearch(draft) === search)) draft = undefined
    setPending({ key, filters: draft })
  }
  const index = scopedAssignmentIdentityIndex(fixture)
  return <AssignmentList fixture={fixture} navigation={{
    filters: draft ?? readAssignmentFilters(search),
    onFiltersChange: (filters) => {
      const next = assignmentFilterSearch(filters)
      if (next === (draft ? assignmentFilterSearch(draft) : search)) return
      setPending({ key, filters })
      void navigate({ search: next }, { replace: true })
    },
    renderDraftAction: (filters) => <ButtonLink to={assignmentDraftPath + assignmentFilterSearch(filters)}>
      Preview new assignment
    </ButtonLink>,
    renderAssignment: (id, filters) => {
      const path = index.get(id) && assignmentDetailPath(id)
      return path ? <IdLink to={path + assignmentFilterSearch(filters)}>{id}</IdLink> : id
    },
  }} />
}

export function AssignmentDetailsPreview({ fixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture }) {
  const { pathname, search } = useLocation()
  const options = assignmentDraftEditOptions(fixture.scope)
  return <AssignmentDetails fixture={fixture} assignmentId={readAssignmentRouteIdentity(pathname)} back={assignmentReturnLink(search)}
    renderActions={(record) => {
      if (record.status !== 'draft') return null
      if (!assignmentDraftEditFields(record, options)) {
        return <span>Draft edit preview unavailable: required recorded draft details are incomplete or inconsistent.</span>
      }
      const path = assignmentDraftEditPath(record.id)
      return path && <ButtonLink to={path + assignmentDetailsSearch(search)}>Preview draft edits</ButtonLink>
    }} />
}

export function AssignmentDecisionHistoryPreview() {
  const { search } = useLocation()
  const selected = showsAssignmentHistory(search)
  return <DecisionHistoryPage additionalSection={
    <>
      <ButtonLink variant="secondary" to={selected ? historyPath : assignmentHistoryPath}>
        {selected ? 'Back to Decision History' : 'View Assignment History'}
      </ButtonLink>
      {selected && <AssignmentHistory fixture={assignmentWorkspace} embedded renderAssignment={(id) => {
        const path = assignmentDetailPath(id)
        return path ? <IdLink to={path + assignmentHistoryOrigin}>{id}</IdLink> : id
      }} />}
    </>
  } />
}
