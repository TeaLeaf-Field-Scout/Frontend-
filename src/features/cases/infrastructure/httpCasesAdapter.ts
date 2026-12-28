import { contractPending, type HttpClient } from '@/shared/api'
import type { CasesPort } from '../application/ports'

export function createHttpCasesAdapter(http: HttpClient): CasesPort {
  void http

  return {
    async getWorkspace() {
      return contractPending('cases.workspace.read')
    },

    async getCase() {
      return contractPending('cases.case.read')
    },

    async getDisease() {
      return contractPending('cases.disease.read')
    },

    async linkPendingReferral() {
      return contractPending('cases.referral.link')
    },

    async recordDiagnosis() {
      return contractPending('cases.diagnosis.record')
    },

    async closeCase() {
      return contractPending('cases.close')
    },

    async saveCatalogDraft() {
      return contractPending('cases.catalog.draft.save')
    },

    async publishCatalogVersion() {
      return contractPending('cases.catalog.version.publish')
    },

    async deactivateDisease() {
      return contractPending('cases.catalog.disease.deactivate')
    },

    async sendAiPrompt() {
      return contractPending('cases.ai.advisory.send')
    },

    async markAllNotificationsRead() {
      return contractPending('cases.notifications.readAll')
    },

    async exportList() {
      return contractPending('cases.export')
    },
  }
}
