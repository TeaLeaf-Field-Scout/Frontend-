import { AppError } from '@/shared/api'
import type { ReviewPort } from './ports'
import {
  approveErrors,
  correctionRequestErrors,
  expertDiagnosisErrors,
  fieldworkAssignmentUpdateErrors,
  flagErrors,
  quarantineAssignmentErrors,
  quarantineAssignmentUpdateErrors,
  referralErrors,
  rejectErrors,
  removeAssignmentErrors,
  resubmissionErrors,
  verifyErrors,
  type FieldErrors,
} from '../domain/rules'

async function guard(errors: FieldErrors): Promise<void> {
  const details = Object.entries(errors).map(([path, message]) => ({ path, message }))
  if (details.length) throw new AppError('validation', details[0].message, { details })
}

const trimmed = <T extends object>(input: T): T =>
  Object.fromEntries(Object.entries(input).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as T

/** Validates every decision with the domain rules before it reaches an adapter. */
export function createReviewUseCases(port: ReviewPort): ReviewPort {
  return {
    ...port,
    async getObservationReview(observationId, signal) {
      if (!observationId.trim()) throw new AppError('validation', 'An observation ID is required.')
      return port.getObservationReview(observationId.trim(), signal)
    },
    async claim(observationId) {
      if (!observationId.trim()) throw new AppError('validation', 'An observation ID is required.')
      return port.claim(observationId.trim())
    },
    async verify(id, input, meta) {
      await guard(verifyErrors(input))
      return port.verify(id, trimmed(input), meta)
    },
    async flag(id, input, meta) {
      await guard(flagErrors(input))
      return port.flag(id, trimmed(input), meta)
    },
    async requestCorrection(id, input, meta) {
      await guard(correctionRequestErrors(input))
      return port.requestCorrection(id, { items: input.items, message: input.message.trim() }, meta)
    },
    async refer(id, input, meta) {
      await guard(referralErrors(input))
      return port.refer(id, trimmed(input), meta)
    },
    async recordExpertDiagnosis(id, input, meta) {
      await guard(expertDiagnosisErrors(input))
      return port.recordExpertDiagnosis(id, trimmed(input), meta)
    },
    async quarantineDivision(id, input, meta) {
      await guard(input.reason.trim() ? {} : { reason: 'Enter the quarantine reason' })
      return port.quarantineDivision(id, trimmed(input), meta)
    },
    async endProcess(id, input, meta) {
      await guard(input.reason.trim() ? {} : { reason: 'Enter the reason for ending the process' })
      return port.endProcess(id, trimmed(input), meta)
    },
    async releaseDivisionQuarantine(id, input, meta) {
      await guard(input.reason.trim() ? {} : { reason: 'Enter the reason for release' })
      return port.releaseDivisionQuarantine(id, trimmed(input), meta)
    },
    async approveCorrection(id, input, meta) {
      await guard(approveErrors(input))
      return port.approveCorrection(id, trimmed(input), meta)
    },
    async rejectCorrection(id, input, meta) {
      await guard(rejectErrors(input))
      return port.rejectCorrection(id, trimmed(input), meta)
    },
    async simulateResubmission(id, input, expectedVersion) {
      await guard(resubmissionErrors(input))
      return port.simulateResubmission(id, trimmed(input), expectedVersion)
    },
    ...(port.getQuarantineAssignmentOptions
      ? {
          async getQuarantineAssignmentOptions(quarantineId, signal) {
            if (!quarantineId.trim()) throw new AppError('validation', 'A quarantine ID is required.')
            return port.getQuarantineAssignmentOptions!(quarantineId.trim(), signal)
          },
        }
      : {}),
    ...(port.createQuarantineAssignments
      ? {
          async createQuarantineAssignments(input, meta) {
            await guard(quarantineAssignmentErrors(input))
            return port.createQuarantineAssignments!(
              {
                ...trimmed(input),
                fieldWorkerIds: input.fieldWorkerIds.map((id) => id.trim()).filter(Boolean),
              },
              meta,
            )
          },
        }
      : {}),
    ...(port.updateQuarantineAssignment
      ? {
          async updateQuarantineAssignment(assignmentId, input, meta) {
            if (!assignmentId.trim()) throw new AppError('validation', 'An assignment ID is required.')
            await guard(quarantineAssignmentUpdateErrors(input))
            return port.updateQuarantineAssignment!(
              assignmentId.trim(),
              {
                ...trimmed(input),
                fieldWorkerId: input.fieldWorkerId?.trim() || null,
              },
              meta,
            )
          },
        }
      : {}),
    ...(port.removeQuarantineAssignment
      ? {
          async removeQuarantineAssignment(assignmentId, input, meta) {
            if (!assignmentId.trim()) throw new AppError('validation', 'An assignment ID is required.')
            await guard(removeAssignmentErrors(input))
            return port.removeQuarantineAssignment!(assignmentId.trim(), trimmed(input), meta)
          },
        }
      : {}),
    ...(port.updateFieldworkAssignment
      ? {
          async updateFieldworkAssignment(assignmentId, input, meta) {
            if (!assignmentId.trim()) throw new AppError('validation', 'An assignment ID is required.')
            await guard(fieldworkAssignmentUpdateErrors(input))
            return port.updateFieldworkAssignment!(
              assignmentId.trim(),
              {
                ...trimmed(input),
                fieldWorkerId: input.fieldWorkerId?.trim() || null,
                taskCategoryId: input.taskCategoryId?.trim() || null,
                taskInputs: input.taskInputs?.map((label) => label.trim()),
              },
              meta,
            )
          },
        }
      : {}),
    ...(port.removeFieldworkAssignment
      ? {
          async removeFieldworkAssignment(assignmentId, input, meta) {
            if (!assignmentId.trim()) throw new AppError('validation', 'An assignment ID is required.')
            await guard(removeAssignmentErrors(input))
            return port.removeFieldworkAssignment!(assignmentId.trim(), trimmed(input), meta)
          },
        }
      : {}),
  }
}
