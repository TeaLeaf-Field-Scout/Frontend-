import { useLocation } from 'react-router'
import { DemoDataBadge, EmptyState, PageHeader } from '@/shared/components'
import { assignmentDraftEditFields } from '../presentation/assignmentDraftEditModel'
import { AssignmentDraftForm } from '../presentation/AssignmentDraftForm'
import { assignmentUnavailableMessage, scopedAssignmentIdentityIndex, type AssignmentReadFixture } from '../presentation/assignmentReadModel'
import { assignmentDraftEditOptions } from './assignmentDraftPreviewOptions'
import { assignmentDetailsSearch, assignmentDraftEditTitle, assignmentReturnLink } from './assignmentPreviewContext'
import { assignmentDetailPath, readAssignmentDraftEditIdentity } from './assignmentPreviewPaths'
import { assignmentWorkspace } from './assignmentPreviewWorkspace'

export function AssignmentDraftEditPreviewPage({ fixture = assignmentWorkspace }: { fixture?: AssignmentReadFixture } = {}) {
  const { pathname, search } = useLocation()
  const id = readAssignmentDraftEditIdentity(pathname)
  const detailsPath = id === undefined ? undefined : assignmentDetailPath(id)
  const record = id === undefined ? null : scopedAssignmentIdentityIndex(fixture).get(id)

  if (!detailsPath || !record || record.status !== 'draft') {
    return (
      <>
        <PageHeader title={assignmentDraftEditTitle} back={assignmentReturnLink(search)} actions={<DemoDataBadge />} />
        <EmptyState title="Assignment unavailable" message={assignmentUnavailableMessage} />
      </>
    )
  }

  const back = {
    label: 'Back to Assignment Details',
    to: detailsPath + assignmentDetailsSearch(search),
  }
  const options = assignmentDraftEditOptions(fixture.scope)
  const initialFields = assignmentDraftEditFields(record, options)

  return (
    <>
      <PageHeader title={assignmentDraftEditTitle} back={back} actions={<DemoDataBadge />}
        subtitle={initialFields ? 'Preview changes to a recorded synthetic draft.' : undefined} />
      {initialFields
        ? <AssignmentDraftForm key={record.id} mode="edit" initialFields={initialFields} options={options} returnPath={back.to} />
        : <EmptyState title="Draft data incomplete" message="This recorded draft cannot initialize the edit preview." />}
    </>
  )
}
