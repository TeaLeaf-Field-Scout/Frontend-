import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAppError, type HttpClient } from '@/shared/api'
import { createHttpCasesAdapter } from './httpCasesAdapter'

const mockHttpClient = {} as HttpClient

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('createHttpCasesAdapter', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  // NEW TEST 1: Bearer authentication and base URL

  it('sends Bearer authentication and prepends the configured base URL without dev headers', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse({
        answer: 'Advisory response',
        citations: [],
        degraded: false,
      }),
    )

    const adapter = createHttpCasesAdapter(mockHttpClient, {
      baseUrl: 'https://cases.example.com/',
      getAccessToken: () => 'test-access-token',
      useDevHeaders: true,
    })

    await adapter.sendAiPrompt({
      prompt: 'Explain this case.',
      idempotencyKey: 'idem-ai-auth-001',
    })

    const [requestUrl, requestInit] = fetchMock.mock.calls[0]
    const headers = requestInit?.headers as Record<string, string>

    expect(requestUrl).toBe(
      'https://cases.example.com/api/v1/assistant/prompt',
    )

    expect(headers.Authorization).toBe('Bearer test-access-token')

    expect(headers['Idempotency-Key']).toBe('idem-ai-auth-001')

    expect(
      Object.keys(headers).some((key) =>
        key.toLowerCase().startsWith('x-dev-'),
      ),
    ).toBe(false)
  })

  // NEW TEST 2: HTTP status mapping

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [503, 'unavailable'],
  ] as const)(
    'maps HTTP %i to AppError kind %s',
    async (status, expectedKind) => {
      fetchMock.mockResolvedValueOnce(
        mockJsonResponse(
          { message: 'Backend error' },
          status,
        ),
      )

      const adapter = createHttpCasesAdapter(mockHttpClient)

      try {
        await adapter.sendAiPrompt({
          prompt: 'Test request.',
          idempotencyKey: 'idem-ai-status-001',
        })

        expect.unreachable('Expected an AppError to be thrown')
      } catch (error) {
        expect(isAppError(error)).toBe(true)

        if (isAppError(error)) {
          expect(error.kind).toBe(expectedKind)
        }
      }
    },
  )

  // EXISTING TEST 1: Diagnosis and priority mapping

  it('maps Moderate severity and P1 priority to backend DTO values with Idempotency-Key', async () => {
    fetchMock
      .mockResolvedValueOnce(
        mockJsonResponse(
          { message: 'Diagnosis recorded' },
          201,
        ),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: 'uuid-1',
          caseId: 'CASE-011',
          referralId: 'REF-011',
          observationId: 'OBS-011',
          estateId: 'EST-001',
          divisionId: 'DIV-002',
          status: 'diagnosed',
          version: 2,
          suspectedDiseaseId: 'DIS-003',
          closedAt: null,
          createdAt: '2026-10-12T08:00:00.000Z',
          updatedAt: '2026-10-12T09:00:00.000Z',
          diagnosis: {
            id: 'diag-uuid',
            diagnosisId: 'DIAG-011',
            confirmedDiseaseUuid: 'dis-uuid',
            catalogVersionPinned: 2,
            severity: 'Medium',
            confirmedSymptomIds: ['SYM-001'],
            clinicalFindings: 'Lesions confirmed',
            reasoning: null,
            recommendedAction: 'Apply fungicide',
            recordedBy: 'USR-005',
            diagnosedAt: '2026-10-12T09:00:00.000Z',
          },
          disease: {
            diseaseId: 'DIS-003',
            name: 'Brown blight',
            pathogen: 'Colletotrichum camelliae',
            category: 'fungal',
            status: 'active',
            catalogVersion: 2,
            summary: 'Brown lesions',
          },
          followUpPlan: {
            priority: 'High',
            dueDate: '2026-10-20T00:00:00.000Z',
            monitoringWindow: '7 days',
            inspectionFocus: 'Check margins',
            notes: 'Inspect plot',
          },
          timeline: [],
        }),
      )

    const adapter = createHttpCasesAdapter(mockHttpClient)

    const updated = await adapter.recordDiagnosis({
      caseId: 'CASE-011',
      diseaseId: 'DIS-003',
      severity: 'Moderate',
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Lesions confirmed',
      recommendedAction: 'Apply fungicide',
      followUpPlan: {
        priority: 'P1',
        notes: 'Inspect plot',
      },
      idempotencyKey: 'idem-001',
      expectedVersion: 1,
    })

    const [postUrl, postInit] = fetchMock.mock.calls[0]

    expect(postUrl).toBe('/api/v1/cases/CASE-011/diagnose')

    expect(
      (postInit?.headers as Record<string, string>)['Idempotency-Key'],
    ).toBe('idem-001')

    const payload = JSON.parse(
      String(postInit?.body),
    ) as Record<string, unknown>

    expect(payload.severity).toBe('Medium')

    expect(
      (payload.followUpPlan as Record<string, unknown>).priority,
    ).toBe('High')

    expect(updated.diagnosis?.severity).toBe('Moderate')
    expect(updated.followUpPlan?.priority).toBe('P1')
  })

  // EXISTING TEST 2: HTTP 409 conflict mapping

  it('converts HTTP 409 responses into AppError conflict', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(
        {
          error: {
            message: 'Case has been modified. Refresh and try again.',
          },
        },
        409,
      ),
    )

    const adapter = createHttpCasesAdapter(mockHttpClient)

    try {
      await adapter.closeCase(
        'CASE-011',
        {
          idempotencyKey: 'idem-002',
          expectedVersion: 1,
        },
      )

      expect.unreachable('Expected conflict error to be thrown')
    } catch (error) {
      expect(isAppError(error)).toBe(true)

      if (isAppError(error)) {
        expect(error.kind).toBe('conflict')
        expect(error.message).toContain('Case has been modified')
      }
    }
  })
})