import type { ReportName } from '../../application/reportContracts'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, Modal, SelectField, TextField } from '@/shared/components'
import { EstateExportError, estateExportRequest, exportFeedback, initiateReportDownload, needsReconciliation, type ExportFormat, type EstateExportSender } from '../../application/estateExport'

import styles from './analytics.module.css'

export type LocalExportSession = { id: string; credential: string }
type DisplayedEstateReport = {
  meta: { snapshotId: string; demo: boolean }
  totals?: { totalObservations: number; confirmedDiagnoses: number }
  viewToken?: string
}

// Retain only a non-secret reconciliation flag across reloads in the current tab.
const reconciliationKey = 'tealeaf.analytics.export.reconciliation'
function restoreUnresolvedAttempt() {
  try {
    const reference = window.sessionStorage.getItem(reconciliationKey)
    if (reference !== null) return new EstateExportError('AUDIT_COMMIT_UNCERTAIN', /^[A-Za-z0-9_-]{1,128}$/.test(reference) ? reference : undefined)
  } catch { /* The in-memory guard remains when session storage is unavailable. */ }
}
let activeAttempt = false
let unresolvedAttempt = restoreUnresolvedAttempt()

export function EstateExportActions({ session, setSession, unified = false, name = 'estates', buttonLabel = 'Export', applied, report, loading, refresh, sendExport }: {
  sendExport: EstateExportSender
  unified?: boolean
  name?: ReportName
  buttonLabel?: string
  session?: LocalExportSession
  setSession: (session?: LocalExportSession) => void
  applied: URLSearchParams
  report?: DisplayedEstateReport
  loading: boolean
  refresh: () => void
}) {
  const [dialog, setDialog] = useState<'connect' | 'format'>()
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [failure, setFailure] = useState<EstateExportError>()
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [staleToken, setStaleToken] = useState<string>()
  const [selectedView, setSelectedView] = useState<string>()
  const [invalidSession, setInvalidSession] = useState(false)
  const controller = useRef<AbortController>(null)
  const credentialInput = useRef<HTMLInputElement>(null)
  useEffect(() => () => { controller.current?.abort() }, [])

  const searchApplied = name === 'estates' && Boolean(applied.get('query')?.trim())
  const selectable = Boolean(report?.viewToken && report.viewToken !== staleToken && report.meta.demo &&
    (!report.totals || report.totals.totalObservations || report.totals.confirmedDiagnoses))
  const blocked = searchApplied
    ? 'Clear the applied division-name search before exporting.'
    : !session && !unified ? 'Connect an authorized synthetic export session.'
      : 'A current synthetic report with matching data is required.'
  const available = selectable && !searchApplied && !loading && !pending && !unresolvedAttempt && (!!session || unified)
  const selectionCurrent = selectedView === report?.viewToken

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credential = credentialInput.current?.value.trim() ?? ''
    if (!/^[a-f0-9]{64}$/.test(credential)) { setInvalidSession(true); return }
    setFailure(undefined)
    setNotice('')
    setSession({ id: crypto.randomUUID(), credential })
    setDialog(undefined)
  }

  async function download() {
    if (!available || !selectionCurrent || !report || (!session && !unified) || controller.current || activeAttempt) return
    const request = new AbortController()
    controller.current = request
    setPending(true)
    setFailure(undefined)
    setNotice('')
    activeAttempt = true
    try {
      const body = estateExportRequest(format, report.meta.snapshotId, report.viewToken, applied, name)
      const artifact = await sendExport(body, session?.credential ?? '', request.signal, name)
      if (request.signal.aborted) throw new EstateExportError('NETWORK_UNCERTAIN')
      initiateReportDownload(artifact.blob, artifact.filename)
      setDialog(undefined)
      setNotice('Download started.')
    } catch (error) {
      const issue = error instanceof EstateExportError ? error : new EstateExportError('NETWORK_UNCERTAIN')
      if (needsReconciliation(issue)) {
        unresolvedAttempt = issue
        try { window.sessionStorage.setItem(reconciliationKey, issue.correlationId ?? '') }
        catch { /* Keep blocking exports in this browser runtime. */ }
      }
      if (!request.signal.aborted) {
        setFailure(issue)
        if (issue.code === 'SNAPSHOT_EXPIRED') setStaleToken(report.viewToken)
        if (issue.code === 'AUTHENTICATION_REQUIRED') setSession(undefined)
        setDialog(undefined)
      }
    } finally {
      activeAttempt = false
      controller.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  const alert = failure ?? unresolvedAttempt
  return <div className={styles.stack}>
    <div className={styles.buttonRow}>
      <Button variant="secondary" icon="download" disabled={!available} title={!available ? blocked : undefined}
        onClick={() => { setFailure(undefined); setNotice(''); setSelectedView(report?.viewToken); setDialog('format') }}>{buttonLabel}</Button>
      {!unified && (!session ? <Button variant="secondary" onClick={() => { setInvalidSession(false); setDialog('connect') }}>Connect export session</Button>
        : <Button variant="secondary" disabled={pending} onClick={() => { setSession(undefined); setNotice(''); setFailure(undefined) }}>Disconnect export session</Button>)}
    </div>
    {searchApplied && <span>{blocked}</span>}
    {alert && <div role="alert">{exportFeedback(alert)}</div>}
    {failure?.code === 'SNAPSHOT_EXPIRED' && <Button variant="secondary" disabled={loading}
      onClick={() => { setFailure(undefined); refresh() }}>Refresh report</Button>}
    {notice && <span role="status">{notice}</span>}
    {!unified && dialog === 'connect' && <Modal open size="small" title="Connect synthetic export session" onClose={() => setDialog(undefined)}>
      <form onSubmit={connect} className={styles.stack}>
        <TextField label="Authorized local export credential" ref={credentialInput} type="password"
          autoComplete="off" spellCheck={false} required data-autofocus
          error={invalidSession ? 'Enter a valid credential issued by the local administrator.' : undefined} />
        <div className={styles.buttonRow}>
          <Button variant="secondary" onClick={() => setDialog(undefined)}>Cancel</Button>
          <Button type="submit">Connect</Button>
        </div>
      </form>
    </Modal>}
    {dialog === 'format' && <Modal open size="small" title={name === 'estates' ? 'Export Estate Overview' : name === 'freshness' ? 'Export Data Freshness report' : 'Export Analytics report'}
      description="The file uses the applied filters and is labeled as synthetic data."
      dismissible={!pending} onClose={() => setDialog(undefined)}
      footer={<div className={styles.buttonRow}>
        <Button variant="secondary" disabled={pending} onClick={() => setDialog(undefined)}>Cancel</Button>
        <Button disabled={pending || !available || !selectionCurrent} onClick={() => { void download() }}>Download</Button>
      </div>}>
      <SelectField label="File format" value={format} disabled={pending} data-autofocus
        options={[{ value: 'pdf', label: 'PDF Report (.pdf)' }, { value: 'xlsx', label: 'Excel Workbook (.xlsx)' }]}
        onChange={event => setFormat(event.target.value === 'xlsx' ? 'xlsx' : 'pdf')} />
      {pending && <p role="status">Preparing and recording your export…</p>}
      {!pending && !selectionCurrent && <p role="alert">The displayed report changed. Close this dialog and review the report before exporting.</p>}
    </Modal>}
  </div>
}
