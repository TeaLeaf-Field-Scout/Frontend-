import { useLocation } from 'react-router'
import { DemoDataBadge, PageHeader } from '@/shared/components'
import { AssignmentDraftForm } from '../presentation/AssignmentDraftForm'
import { assignmentDraftPreviewOptions } from './assignmentDraftPreviewOptions'
import { assignmentListReturnPath } from './assignmentPreviewContext'

export function AssignmentDraftPreviewPage() {
  const { search } = useLocation()
  const returnPath = assignmentListReturnPath(search)

  return (
    <>
      <PageHeader title="Assignment Draft Preview" subtitle="Check draft inputs using synthetic options."
        back={{ to: returnPath, label: 'Back to Fieldwork Assignments' }} actions={<DemoDataBadge />} />
      <AssignmentDraftForm options={assignmentDraftPreviewOptions} returnPath={returnPath} />
    </>
  )
}
