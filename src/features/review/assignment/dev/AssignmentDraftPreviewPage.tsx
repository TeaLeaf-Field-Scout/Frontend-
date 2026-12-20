import { useLocation } from 'react-router'
import { PageHeader } from '@/shared/components'
import { AssignmentDraftForm } from '../presentation/AssignmentDraftForm'
import { assignmentDraftPreviewOptions } from './assignmentDraftPreviewOptions'
import { assignmentListReturnPath } from './assignmentPreviewContext'

export function AssignmentDraftPreviewPage() {
  const { search } = useLocation()
  const returnPath = assignmentListReturnPath(search)

  return (
    <>
      <PageHeader title="Assignment Draft Preview" subtitle="Check draft inputs using synthetic options."
        back={{ to: returnPath, label: 'Back to Fieldwork Assignments' }} />
      <AssignmentDraftForm options={assignmentDraftPreviewOptions} returnPath={returnPath} />
    </>
  )
}
