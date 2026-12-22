import type { CasesWorkspace } from '../domain/models'

const STORAGE_KEY = 'tealeaf-cases-fixture-v1'

export function readFixtureCasesWorkspace(): CasesWorkspace | null {
    if (typeof window === 'undefined') {
        return null
    }

    try {
        const storedData = window.localStorage.getItem(STORAGE_KEY)
        if (!storedData) {
            return null
        }

        const parsedData: unknown = JSON.parse(storedData)
        if (!isCasesWorkspace(parsedData)) {
            return null
        }

        return parsedData
    } catch {
        return null
    }
}

export function writeFixtureCasesWorkspace(workspace: CasesWorkspace): boolean {
    if (typeof window === 'undefined') {
        return false
    }

    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace))
        return true
    } catch {
        return false
    }
}

export function resetFixtureCasesWorkspace(): boolean {
    if (typeof window === 'undefined') {
        return false
    }

    try {
        window.localStorage.removeItem(STORAGE_KEY)
        return true
    } catch {
        return false
    }
}

function isCasesWorkspace(value: unknown): value is CasesWorkspace {
    if (typeof value !== 'object' || value === null) {
        return false
    }

    const workspace = value as Record<string, unknown>
    const kpi = workspace.kpi

    if (typeof kpi !== 'object' || kpi === null) {
        return false
    }

    const summary = kpi as Record<string, unknown>

    return (
        Array.isArray(workspace.cases) &&
        Array.isArray(workspace.pendingReferrals) &&
        Array.isArray(workspace.catalogVersions) &&
        Array.isArray(workspace.diseases) &&
        Array.isArray(workspace.notifications) &&
        typeof summary.totalCases === 'number' &&
        typeof summary.pendingLinkCount === 'number' &&
        typeof summary.awaitingDiagnosisCount === 'number' &&
        typeof summary.diagnosedCount === 'number' &&
        typeof summary.closedCount === 'number'
    )
}
