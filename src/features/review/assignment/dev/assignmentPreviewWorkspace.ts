import type { AssignmentReadFixture } from '../presentation/assignmentReadModel'
import { assignmentListFixture } from '../testing/assignmentListFixture'
import { assignmentReadFixture } from '../testing/assignmentReadFixture'

// The read surfaces share these explicit pairs, recorded assignments and fixed clock.
export const assignmentWorkspace: AssignmentReadFixture = {
  ...assignmentReadFixture,
  scope: [...assignmentListFixture.scope, ...assignmentReadFixture.scope],
  estates: [...assignmentListFixture.estates, ...assignmentReadFixture.estates],
  divisions: [...assignmentListFixture.divisions, ...assignmentReadFixture.divisions],
  assignments: [...assignmentListFixture.assignments, ...assignmentReadFixture.assignments],
}
