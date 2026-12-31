import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { assignmentDetailSegment, assignmentDraftEditSegment, assignmentDraftSegment, assignmentListPath, assignmentSegment } from '@/features/review/assignment/dev/assignmentPreviewPaths'
import { archivedObservationOrigin, observationNavigationState, queueReturnState } from '@/features/review/dev/observationQueueNavigation'
import {
  correctionQueuePath,
  correctionQueueSegment,
  dashboardPath,
  divisionQuarantineDetailSegment,
  divisionQuarantineNewSegment,
  divisionQuarantinePath,
  divisionQuarantineSegment,
  historyPath,
  historySegment,
  observationPath,
  observationSegment,
  quarantineAssignmentNewSegment,
  quarantinePath,
  quarantineSegment,
  queuePath,
  referralsPath,
  referralsSegment,
  reviewPreviewPaths,
} from '@/features/review/dev/reviewPreviewPaths'
import type { RoleNavigation } from './navigation'
import type { RouteHandle } from './routeHandle'

const observationRoute = `${observationSegment}/:observationId`

function observationParentBreadcrumb(search: string, state: unknown) {
  return observationNavigationState(state) === archivedObservationOrigin
    ? { label: 'Decision History', to: historyPath }
    : { label: 'Observation Review', to: reviewPreviewPaths.queue(search), state: queueReturnState(state) }
}

function observationBreadcrumbs(leafLabel?: string): RouteHandle {
  return {
    breadcrumbs: ({ observationId }, search, state) => [
      { label: 'Review', to: dashboardPath },
      observationParentBreadcrumb(search, state),
      ...(observationId ? [{
        label: observationId,
        to: leafLabel ? reviewPreviewPaths.observation(observationId, search) : undefined,
        state: leafLabel ? observationNavigationState(state) : undefined,
      }] : []),
      ...(leafLabel ? [{ label: leafLabel }] : []),
    ],
  }
}

/**
 * Review sidebar order and canonical production paths.
 * Dashboard            /reviews/dashboard
 * Observation Review   /reviews
 * Corrections          /reviews/corrections
 * Expert Referrals     /reviews/referrals
 * Quarantine           /quarantine
 * Decision History     /reviews/history
 *
 * Add preview links as their corresponding pages are migrated.
 */
export const reviewPreviewNavigation: RoleNavigation = {
  groups: [
    {
      label: 'Review',
      items: [
        {
          label: 'Dashboard',
          to: dashboardPath,
          icon: 'columns',
          end: true,
        },
        {
          label: 'Fieldwork Assignments',
          to: assignmentListPath,
          icon: 'clip',
        },
        {
          label: 'Observation Review',
          to: queuePath,
          icon: 'inbox',
          end: true,
          activePaths: [observationPath],
        },
        {
          label: 'Corrections',
          to: correctionQueuePath,
          icon: 'edit',
        },
        {
          label: 'Expert Referrals',
          to: referralsPath,
          icon: 'send',
        },
        {
          label: 'Quarantine',
          to: divisionQuarantinePath,
          icon: 'archive',
          end: false,
          activePaths: [quarantinePath],
        },
        {
          label: 'Decision History',
          to: historyPath,
          icon: 'history',
          end: true,
        },
      ],
    },
  ],
}

export const loadPreviewLayout = async () => {
  const { ReviewPreviewLayout } = await import(
    '@/features/review/dev/ReviewPreviewLayout'
  )
  return { Component: ReviewPreviewLayout }
}

export const loadPreviewDashboard = async () => {
  const { ReviewDashboardPage } = await import(
    '@/features/review/presentation/pages/ReviewDashboardPage'
  )
  return {
    Component: () => createElement<{ queuePath?: string; preview?: boolean; assignmentPath?: string }>(
      ReviewDashboardPage, { queuePath, preview: true, assignmentPath: assignmentListPath },
    ),
  }
}

export const reviewPreviewRoutes: RouteObject[] = import.meta.env.DEV ? [
  {
    path: queuePath,
    lazy: loadPreviewLayout,
    children: [
      {
        path: assignmentSegment,
        lazy: async () => ({
          Component: (await import('@/features/review/assignment/dev/AssignmentPreviewPages')).AssignmentListPreview,
        }),
        handle: {
          breadcrumbs: [{ label: 'Review', to: dashboardPath }, { label: 'Fieldwork Assignments' }],
        } satisfies RouteHandle,
      },
      {
        path: assignmentDraftSegment,
        lazy: async () => {
          const [{ AssignmentDraftPreviewPage }, { assignmentDraftBreadcrumbs }] = await Promise.all([
            import('@/features/review/assignment/dev/AssignmentDraftPreviewPage'),
            import('@/features/review/assignment/dev/assignmentPreviewContext'),
          ])
          return {
            Component: AssignmentDraftPreviewPage,
            handle: { breadcrumbs: (_params, search) => assignmentDraftBreadcrumbs(search) } satisfies RouteHandle,
          }
        },
      },
      {
        path: assignmentDraftEditSegment,
        lazy: async () => {
          const [{ AssignmentDraftEditPreviewPage }, { assignmentDraftEditBreadcrumbs }] = await Promise.all([
            import('@/features/review/assignment/dev/AssignmentDraftEditPreviewPage'),
            import('@/features/review/assignment/dev/assignmentPreviewContext'),
          ])
          return {
            Component: AssignmentDraftEditPreviewPage,
            handle: { breadcrumbs: (_params, search) => assignmentDraftEditBreadcrumbs(search) } satisfies RouteHandle,
          }
        },
      },
      {
        path: assignmentDetailSegment,
        lazy: async () => {
          const [{ AssignmentDetailsPreview }, { assignmentDetailsBreadcrumbs }] = await Promise.all([
            import('@/features/review/assignment/dev/AssignmentPreviewPages'),
            import('@/features/review/assignment/dev/assignmentPreviewContext'),
          ])
          return {
            Component: AssignmentDetailsPreview,
            handle: { breadcrumbs: (_params, search) => assignmentDetailsBreadcrumbs(search) } satisfies RouteHandle,
          }
        },
      },
      {
        path: divisionQuarantineSegment,
        lazy: async () => {
          const { DivisionOperationalQuarantinePage } = await import('@/features/review/presentation/pages/DivisionOperationalQuarantinePage')
          return { Component: DivisionOperationalQuarantinePage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Division Operational Quarantine' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: divisionQuarantineNewSegment,
        lazy: async () => {
          const { DivisionQuarantineFormPage } = await import('@/features/review/presentation/pages/DivisionQuarantineWorkflowPages')
          return { Component: DivisionQuarantineFormPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Division Operational Quarantine', to: divisionQuarantinePath },
            { label: 'Quarantine a Division' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: divisionQuarantineDetailSegment,
        lazy: async () => {
          const { DivisionQuarantineDetailPage } = await import('@/features/review/presentation/pages/DivisionQuarantineWorkflowPages')
          return { Component: DivisionQuarantineDetailPage }
        },
        handle: {
          breadcrumbs: ({ quarantineId }) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Division Operational Quarantine', to: divisionQuarantinePath },
            { label: quarantineId ?? 'Division Quarantine' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: quarantineAssignmentNewSegment,
        lazy: async () => {
          const { QuarantineAssignmentCreatePage } = await import('@/features/review/presentation/pages/DivisionQuarantineWorkflowPages')
          return { Component: QuarantineAssignmentCreatePage }
        },
        handle: {
          breadcrumbs: ({ quarantineId }) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Division Operational Quarantine', to: divisionQuarantinePath },
            ...(quarantineId ? [{ label: quarantineId, to: reviewPreviewPaths.divisionQuarantine(quarantineId) }] : []),
            { label: 'Create Quarantine Assignment' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: historySegment,
        lazy: async () => {
          const { AssignmentDecisionHistoryPreview } = await import('@/features/review/assignment/dev/AssignmentPreviewPages')
          return { Component: AssignmentDecisionHistoryPreview }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Decision History' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: quarantineSegment,
        lazy: async () => {
          const { QuarantineQueuePage } = await import('@/features/review/presentation/pages/QuarantineQueuePage')
          return { Component: QuarantineQueuePage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Ingestion Quarantine Queue' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${quarantineSegment}/:quarantineId`,
        lazy: async () => {
          const { QuarantineRecordPage } = await import('@/features/review/presentation/pages/QuarantineRecordPage')
          return { Component: QuarantineRecordPage }
        },
        handle: {
          breadcrumbs: ({ quarantineId }) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Ingestion Quarantine Queue', to: quarantinePath },
            { label: quarantineId ?? 'Quarantine Record' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: referralsSegment,
        lazy: async () => {
          const { ReferralsPage } = await import('@/features/review/presentation/pages/ReferralsPage')
          return { Component: ReferralsPage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Expert Referrals' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${referralsSegment}/:referralId/diagnosis`,
        lazy: async () => {
          const { ExpertDiagnosisPage } = await import('@/features/review/presentation/pages/ExpertDiagnosisPage')
          return { Component: ExpertDiagnosisPage }
        },
        handle: {
          breadcrumbs: (_params, search) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Expert Referrals', to: reviewPreviewPaths.referrals(search) },
            { label: 'Expert Diagnosis' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: correctionQueueSegment,
        lazy: async () => {
          const { CorrectionQueuePage } = await import('@/features/review/presentation/pages/CorrectionQueuePage')
          return { Component: CorrectionQueuePage }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Correction Queue' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${correctionQueueSegment}/:correctionId`,
        lazy: async () => {
          const { CorrectionDetailPage } = await import('@/features/review/presentation/pages/CorrectionDetailPage')
          return { Component: () => createElement<{ interactive?: boolean }>(CorrectionDetailPage, { interactive: true }) }
        },
        handle: {
          breadcrumbs: ({ correctionId }, search) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Correction Queue', to: reviewPreviewPaths.correctionQueue(search) },
            { label: correctionId ?? 'Correction Details' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${correctionQueueSegment}/:correctionId/approve`,
        lazy: async () => {
          const { CorrectionDecisionPage } = await import('@/features/review/presentation/pages/CorrectionDecisionPage')
          return { Component: () => createElement(CorrectionDecisionPage, { kind: 'approve' }) }
        },
        handle: {
          breadcrumbs: ({ correctionId }, search) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Correction Queue', to: reviewPreviewPaths.correctionQueue(search) },
            ...(correctionId ? [{ label: correctionId, to: reviewPreviewPaths.correction(correctionId, search) }] : []),
            { label: 'Approve Correction' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${correctionQueueSegment}/:correctionId/reject`,
        lazy: async () => {
          const { CorrectionDecisionPage } = await import('@/features/review/presentation/pages/CorrectionDecisionPage')
          return { Component: () => createElement(CorrectionDecisionPage, { kind: 'reject' }) }
        },
        handle: {
          breadcrumbs: ({ correctionId }, search) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Correction Queue', to: reviewPreviewPaths.correctionQueue(search) },
            ...(correctionId ? [{ label: correctionId, to: reviewPreviewPaths.correction(correctionId, search) }] : []),
            { label: 'Reject Correction' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: `${correctionQueueSegment}/:correctionId/compare`,
        lazy: async () => {
          const { CorrectionComparePage } = await import('@/features/review/presentation/pages/CorrectionComparePage')
          return { Component: CorrectionComparePage }
        },
        handle: {
          breadcrumbs: ({ correctionId }, search) => [
            { label: 'Review', to: dashboardPath },
            { label: 'Correction Queue', to: reviewPreviewPaths.correctionQueue(search) },
            ...(correctionId ? [{ label: correctionId, to: reviewPreviewPaths.correction(correctionId, search) }] : []),
            { label: 'Compare Revision' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: 'dashboard',
        lazy: loadPreviewDashboard,
        handle: {
          breadcrumbs: [
            { label: 'Review' },
            { label: 'Dashboard' },
          ],
        } satisfies RouteHandle,
      },
      {
        index: true,
        lazy: async () => {
          const { ReviewQueuePage } = await import(
            '@/features/review/presentation/pages/ReviewQueuePage'
          )
          return { Component: () => createElement<{ preview?: boolean }>(ReviewQueuePage, { preview: true }) }
        },
        handle: {
          breadcrumbs: [
            { label: 'Review', to: dashboardPath },
            { label: 'Observation Review' },
          ],
        } satisfies RouteHandle,
      },
      {
        path: observationRoute,
        lazy: async () => {
          const { ObservationReviewPage } = await import('@/features/review/presentation/pages/ObservationReviewPage')
          return { Component: () => createElement<{ preview?: boolean }>(ObservationReviewPage, { preview: true }) }
        },
        handle: observationBreadcrumbs(),
      },
      ...([
        ['verify', 'verify', 'Verify Observation'],
        ['flag', 'flag', 'Flag Observation'],
        ['correction', 'request-correction', 'Request Correction'],
        ['refer', 'refer', 'Refer to Expert'],
      ] as const).map(([segment, kind, title]): RouteObject => ({
        path: `${observationRoute}/${segment}`,
        lazy: async () => {
          const { ObservationDecisionPage } = await import('@/features/review/presentation/pages/ObservationDecisionPage')
          return { Component: () => createElement(ObservationDecisionPage, { kind }) }
        },
        handle: observationBreadcrumbs(title),
      })),
      {
        path: `${observationRoute}/compare`,
        lazy: async () => {
          const { ObservationComparePage } = await import('@/features/review/presentation/pages/ObservationComparePage')
          return { Component: () => createElement<{ preview?: boolean }>(ObservationComparePage, { preview: true }) }
        },
        handle: observationBreadcrumbs('Compare Versions'),
      },
      {
        path: `${observationRoute}/evidence`,
        lazy: async () => {
          const { ObservationEvidencePage } = await import('@/features/review/presentation/pages/ObservationEvidencePage')
          return { Component: ObservationEvidencePage }
        },
        handle: {
          breadcrumbs: (_params, search, state) => [
            { label: 'Review', to: dashboardPath },
            observationParentBreadcrumb(search, state),
            { label: 'Evidence Viewer' },
          ],
        } satisfies RouteHandle,
      },
    ],
  },
] : []
