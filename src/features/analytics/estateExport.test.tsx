import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EstateExportActions } from './presentation/components/EstateExportActions'
import { estateExportRequest, safeExportFilename, initiateReportDownload } from './application/estateExport'
import { downloadEstateExport } from './infrastructure/estateExportClient'

const session = { id: 'mock-session', credential: 'a'.repeat(64) }
const report = { meta: { snapshotId: 'practice-v1', demo: true }, totals: { totalObservations: 33, confirmedDiagnoses: 2 }, viewToken: 'proof' }
const props = { sendExport: downloadEstateExport, session, setSession: vi.fn(), applied: new URLSearchParams('period=30&sort=name'), report, loading: false, refresh: vi.fn() }
const binary = (format: 'pdf' | 'xlsx', content?: string) => new Response(content ?? (format === 'pdf' ? '%PDF-mock' : 'PK\x03\x04mock'), {
  headers: { 'content-type': format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
})
const apiError = (code: string, status: number) => new Response(JSON.stringify({ error: { code, message: '<unsafe diagnostic>', correlationId: 'evidence-1' } }), {
  status, headers: { 'content-type': 'application/json' },
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('Estate Overview export contract', () => {
  it('serializes only the displayed estate filters and the exact server proof', () => {
    expect(estateExportRequest('xlsx', 'practice-v1', 'proof', new URLSearchParams('estateId=est-01&divisionId=div-01&diseaseId=safe&sort=name&direction=desc&period=custom&from=2026-10-01&to=2026-10-24&cursor=ignored&limit=5&version=old'))).toEqual({
      format: 'xlsx', version: 'practice-v1', viewToken: 'proof',
      filters: { estateId:'est-01', divisionId:'div-01', diseaseId:'safe', sort:'name', direction:'desc', period:'custom', from:'2026-10-01', to:'2026-10-24' },
    })
    expect(() => estateExportRequest('pdf', 'practice-v1', undefined, props.applied)).toThrow('SNAPSHOT_EXPIRED')
    expect(() => estateExportRequest('pdf', 'practice-v1', 'proof', new URLSearchParams('query=North'))).toThrow('UNSUPPORTED_SEARCH')
    expect(() => estateExportRequest('pdf', 'practice-v1', 'proof', new URLSearchParams('period=30&period=90'))).toThrow('VALIDATION_ERROR')
  })

  it('accepts safe names and rejects path, control, and wrong suffix values', () => {
    expect(safeExportFilename('attachment; filename="estate-overview-20261204.pdf"', 'pdf')).toBe('estate-overview-20261204.pdf')
    for (const value of [null, 'attachment; filename="../wrong.pdf"', 'attachment; filename="part\n.pdf"', 'attachment; filename="report.xlsx"']) {
      expect(safeExportFilename(value, 'pdf')).toBe('estate-overview.pdf')
    }
  })

  it('initiates a download and revokes its object URL', () => {
    vi.useFakeTimers()
    const createObjectURL = vi.fn(() => 'blob:mock')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    initiateReportDownload(new Blob(['file']), 'x.pdf')
    expect(click).toHaveBeenCalledOnce()
    expect(document.querySelector('a[download]')).toBeNull()
    vi.advanceTimersByTime(1_000)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
  })

  it.each(['pdf', 'xlsx'] as const)('posts the exact %s contract and returns a typed binary', async format => {
    const fetch = vi.fn().mockResolvedValue(binary(format))
    vi.stubGlobal('fetch', fetch)
    const body = estateExportRequest(format, report.meta.snapshotId, report.viewToken, props.applied)
    const result = await downloadEstateExport(body, session.credential, new AbortController().signal)
    expect(result.filename).toBe('estate-overview.' + format)
    expect(fetch).toHaveBeenCalledWith('/api/v1/analytics/estates/export', expect.objectContaining({
      method:'POST', body:JSON.stringify(body), credentials:'omit', redirect:'error',
      headers:expect.objectContaining({ Authorization:'Bearer ' + session.credential }),
    }))
  })
  it.each([() => new Response('{}', { headers: { 'content-type': 'application/json' } }), () => binary('pdf', ''), () => binary('pdf', 'wrong')])('rejects unexpected or empty successful bytes', async response => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response()))
    await expect(downloadEstateExport(estateExportRequest('pdf', 'practice-v1', 'proof', props.applied), session.credential, new AbortController().signal)).rejects.toMatchObject({ code:'INVALID_ARTIFACT' })
  })
  it.each([['AUDIT_UNAVAILABLE',503],['AUDIT_COMMIT_UNCERTAIN',503],['SNAPSHOT_EXPIRED',409],['FORBIDDEN',403]] as const)('retains sanitized %s without retrying', async (code,status) => {
    const fetch = vi.fn().mockResolvedValue(apiError(code,status))
    vi.stubGlobal('fetch', fetch)
    await expect(downloadEstateExport(estateExportRequest('pdf','practice-v1','proof',props.applied),session.credential,new AbortController().signal)).rejects.toMatchObject({code,correlationId:'evidence-1'})
    expect(fetch).toHaveBeenCalledOnce()
  })
  it('treats a broken connection after submission as uncertain', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('connection lost')))
    await expect(downloadEstateExport(estateExportRequest('pdf','practice-v1','proof',props.applied),session.credential,new AbortController().signal)).rejects.toMatchObject({code:'NETWORK_UNCERTAIN'})
  })
})

describe('Estate Overview export UI', () => {
  it('disables export without a proof or when search is applied', () => {
    const ui = render(<EstateExportActions {...props} report={{ ...report, viewToken: undefined }} />)
    expect(screen.getByRole('button',{name:'Export'})).toBeDisabled()
    ui.rerender(<EstateExportActions {...props} applied={new URLSearchParams('query=Hill')} />)
    expect(screen.getByRole('button',{name:'Export'})).toBeDisabled()
    expect(screen.getByText(/Clear the applied division-name search/)).toBeVisible()
  })
  it('rejects changed view while the existing format dialog is open', () => {
    const ui = render(<EstateExportActions {...props} />)
    fireEvent.click(screen.getByRole('button',{name:'Export'}))
    ui.rerender(<EstateExportActions {...props} report={{ ...report, viewToken:'replacement' }} />)
    expect(screen.getByRole('button',{name:'Download'})).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('displayed report changed')
  })
  it('serializes the selected Excel request once, shows progress, and stops on expiry', async () => {
    let complete!: (response: Response) => void
    const fetch = vi.fn(() => new Promise<Response>(resolve => { complete = resolve }))
    vi.stubGlobal('fetch', fetch)
    render(<EstateExportActions {...props} />)
    fireEvent.click(screen.getByRole('button',{name:'Export'}))
    fireEvent.change(screen.getByLabelText('File format'),{target:{value:'xlsx'}})
    const download = screen.getByRole('button',{name:'Download'})
    fireEvent.click(download)
    fireEvent.click(download)
    expect(fetch).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('Preparing')
    expect(JSON.parse(fetch.mock.calls.length ? (vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit])[1].body as string : '{}')).toMatchObject({format:'xlsx',viewToken:'proof',filters:{period:'30',sort:'name'}})
    complete(apiError('SNAPSHOT_EXPIRED',409))
    await waitFor(() => expect(screen.getByRole('button',{name:'Refresh report'})).toBeVisible())
    expect(screen.getByRole('button',{name:'Export'})).toBeDisabled()
    fireEvent.click(screen.getByRole('button',{name:'Refresh report'}))
    expect(props.refresh).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledOnce()
  })
  it('blocks another request when PostgreSQL audit commit is uncertain', async () => {
    const fetch = vi.fn().mockResolvedValue(apiError('AUDIT_COMMIT_UNCERTAIN',503))
    vi.stubGlobal('fetch', fetch)
    render(<EstateExportActions {...props} />)
    fireEvent.click(screen.getByRole('button',{name:'Export'}))
    fireEvent.click(screen.getByRole('button',{name:'Download'}))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/reconcile/i))
    expect(screen.getByRole('button',{name:'Export'})).toBeDisabled()
    expect(fetch).toHaveBeenCalledOnce()
  })
})
