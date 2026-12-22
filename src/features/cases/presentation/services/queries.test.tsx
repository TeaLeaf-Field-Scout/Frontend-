import type { PropsWithChildren } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CasesUseCases } from '../../application/casesUseCases'
import type { CasesWorkspace } from '../../domain/models'
import { CasesServicesProvider } from './casesServices'
import type { CasesServices } from './casesServicesContext'
import { useCasesActions, useCasesWorkspace } from './queries'

function createTestEnvironment() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  const workspace = {
    cases: [
      { id: 'CASE-011' },
      { id: 'CASE-023' },
      { id: 'CASE-047' },
      { id: 'CASE-006' },
      { id: 'CASE-042' },
    ],
    kpi: {
      totalCases: 5,
      pendingLinkCount: 1,
      awaitingDiagnosisCount: 3,
      diagnosedCount: 2,
      closedCount: 0,
    },
  } as unknown as CasesWorkspace

  const getWorkspace = vi.fn(async () => workspace)
  const markAllNotificationsRead = vi.fn(async () => workspace)

  const useCases = {
    getWorkspace,
    markAllNotificationsRead,
  } as unknown as CasesUseCases

  const services: CasesServices = {
    useCases,
    demo: true,
  }

  function wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <CasesServicesProvider services={services}>
          {children}
        </CasesServicesProvider>
      </QueryClientProvider>
    )
  }

  return {
    wrapper,
    getWorkspace,
  }
}

describe('Cases query hooks', () => {
  it('loads workspace cases and KPI data', async () => {
    const { wrapper } = createTestEnvironment()

    const { result } = renderHook(() => useCasesWorkspace(), { wrapper })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })

    expect(result.current.data?.cases).toHaveLength(5)
    expect(result.current.data?.kpi).toEqual({
      totalCases: 5,
      pendingLinkCount: 1,
      awaitingDiagnosisCount: 3,
      diagnosedCount: 2,
      closedCount: 0,
    })
  })

  it('refreshes workspace after a successful mutation', async () => {
    const { wrapper, getWorkspace } = createTestEnvironment()

    const { result: workspaceResult } = renderHook(() => useCasesWorkspace(), { wrapper })

    await waitFor(() => {
      expect(workspaceResult.current.isSuccess).toBe(true)
    })

    const callsBeforeMutation = getWorkspace.mock.calls.length

    const { result: actionsResult } = renderHook(() => useCasesActions(), { wrapper })

    await act(async () => {
      await actionsResult.current.markAllNotificationsRead.mutateAsync()
    })

    await waitFor(() => {
      expect(getWorkspace).toHaveBeenCalledTimes(callsBeforeMutation + 1)
    })
  })
})
