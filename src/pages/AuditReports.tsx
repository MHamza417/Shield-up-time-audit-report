import { useEffect, useState, type FormEvent } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ApiError, auditApi, auditBlob } from '../api/client'
import type { AuditClient, AuditPdfStatus, AuditRequest, AuditRequestCreated, AuditSite, AuditTrendPoint } from '../api/types'
import { Button, Card, Empty, ErrorBox, Spinner } from '../components/ui'

const HEADER_LABELS: Record<string, string> = {
  'strict-transport-security': 'Strict-Transport-Security',
  'content-security-policy': 'Content-Security-Policy',
  'x-content-type-options': 'X-Content-Type-Options',
  'x-frame-options': 'X-Frame-Options / frame-ancestors',
  'referrer-policy': 'Referrer-Policy',
  'permissions-policy': 'Permissions-Policy',
}

const LIGHTHOUSE_METRIC_LABELS: Record<string, string> = {
  'first-contentful-paint': 'First Contentful Paint',
  'largest-contentful-paint': 'Largest Contentful Paint',
  'speed-index': 'Speed Index',
  'total-blocking-time': 'Total Blocking Time',
  'cumulative-layout-shift': 'Cumulative Layout Shift',
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function requestError(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function formatMonth(month: string) {
  const [year, monthNumber] = month.split('-').map(Number)
  return `${MONTH_NAMES[monthNumber - 1]} '${String(year).slice(-2)}`
}

function previousMonthKey(month: string) {
  const [year, monthNumber] = month.split('-').map(Number)
  const previous = new Date(Date.UTC(year, monthNumber - 2, 1))
  return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, '0')}`
}

function scoreChange(
  points: AuditTrendPoint[],
  key: 'overall_score' | 'performance_score' | 'security_score',
): number | null {
  const current = [...points].reverse().find((point) => point[key] !== null)
  const currentScore = current?.[key]
  if (!current || currentScore === null || currentScore === undefined) return null
  const previous = points.find((point) => point.month === previousMonthKey(current.month))
  const previousScore = previous?.[key]
  return previousScore === null || previousScore === undefined
    ? null
    : currentScore - previousScore
}

function ChangeValue({ value }: { value: number | null }) {
  if (value === null) return <span className="text-slate-400">No previous-month score</span>
  const color = value > 0 ? 'text-emerald-700' : value < 0 ? 'text-red-700' : 'text-slate-600'
  const symbol = value > 0 ? '↑' : value < 0 ? '↓' : '→'
  return <span className={`font-semibold ${color}`}>{symbol} {value > 0 ? '+' : ''}{value} pts</span>
}

export default function AuditReports() {
  const [sites, setSites] = useState<AuditSite[]>([])
  const [clients, setClients] = useState<AuditClient[]>([])
  const [selectedSiteId, setSelectedSiteId] = useState('')
  const [selectedClientId, setSelectedClientId] = useState('')
  const [request, setRequest] = useState<AuditRequest | null>(null)
  const [trendPoints, setTrendPoints] = useState<AuditTrendPoint[]>([])
  const [loadingTrends, setLoadingTrends] = useState(false)
  const [trendError, setTrendError] = useState<string | null>(null)
  const [siteName, setSiteName] = useState('')
  const [siteUrl, setSiteUrl] = useState('')
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false)
  const [loadingSites, setLoadingSites] = useState(true)
  const [savingSite, setSavingSite] = useState(false)
  const [queueingAudit, setQueueingAudit] = useState(false)
  const [pdfStatus, setPdfStatus] = useState<AuditPdfStatus | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [queueingPdf, setQueueingPdf] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestId = request?.id
  const requestStatus = request?.status

  useEffect(() => {
    let active = true
    Promise.all([
      auditApi<AuditSite[]>('/api/sites'),
      auditApi<AuditClient[]>('/api/clients'),
    ])
      .then(([items, clientItems]) => {
        if (!active) return
        setSites(items)
        setClients(clientItems)
        if (items.length) setSelectedSiteId(String(items[0].id))
      })
      .catch((cause: unknown) => {
        if (active) setError(requestError(cause))
      })
      .finally(() => {
        if (active) setLoadingSites(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedSiteId) {
      setTrendPoints([])
      setLoadingTrends(false)
      return
    }

    let active = true
    setTrendPoints([])
    setTrendError(null)
    setLoadingTrends(true)
    auditApi<AuditTrendPoint[]>(`/api/sites/${selectedSiteId}/trends?months=12`)
      .then((points) => {
        if (active) setTrendPoints(points)
      })
      .catch((cause: unknown) => {
        if (active) setTrendError(requestError(cause))
      })
      .finally(() => {
        if (active) setLoadingTrends(false)
      })
    return () => { active = false }
  }, [selectedSiteId])

  useEffect(() => {
    if (!requestId || (requestStatus !== 'queued' && requestStatus !== 'running')) return

    let active = true
    let timeoutId: number
    const poll = async () => {
      try {
        const latest = await auditApi<AuditRequest>(`/api/audits/${requestId}`)
        if (!active) return
        setRequest(latest)
        setError(null)
        if (latest.status === 'queued' || latest.status === 'running') {
          timeoutId = window.setTimeout(poll, 1500)
        }
      } catch (cause: unknown) {
        if (!active) return
        setError(requestError(cause))
        if (!(cause instanceof ApiError && cause.status === 404)) {
          timeoutId = window.setTimeout(poll, 4000)
        }
      }
    }

    timeoutId = window.setTimeout(poll, 1000)
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [requestId, requestStatus])

  useEffect(() => {
    if (!requestId || requestStatus !== 'completed') {
      setPdfStatus(null)
      return
    }

    let active = true
    let timeoutId: number
    const poll = async () => {
      try {
        const latest = await auditApi<AuditPdfStatus>(`/api/audits/${requestId}/pdf`)
        if (!active) return
        setPdfStatus(latest)
        setPdfError(null)
        if (latest.status === 'queued' || latest.status === 'running') {
          timeoutId = window.setTimeout(poll, 1500)
        }
      } catch (cause: unknown) {
        if (!active) return
        if (cause instanceof ApiError && cause.status === 404) {
          setPdfStatus(null)
          return
        }
        setPdfError(requestError(cause))
      }
    }

    void poll()
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [requestId, requestStatus, pdfStatus?.status])

  async function addSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingSite(true)
    setError(null)
    try {
      const created = await auditApi<AuditSite>('/api/sites', {
        method: 'POST',
        body: {
          name: siteName.trim(),
          url: siteUrl.trim(),
          authorization_confirmed: authorizationConfirmed,
          client_id: selectedClientId ? Number(selectedClientId) : null,
        },
      })
      setSites((current) => [created, ...current])
      setSelectedSiteId(String(created.id))
      setRequest(null)
      setSiteName('')
      setSiteUrl('')
      setAuthorizationConfirmed(false)
      setSelectedClientId('')
    } catch (cause: unknown) {
      setError(requestError(cause))
    } finally {
      setSavingSite(false)
    }
  }

  async function runAudit() {
    if (!selectedSiteId) return
    setQueueingAudit(true)
    setError(null)
    try {
      const queued = await auditApi<AuditRequestCreated>(`/api/sites/${selectedSiteId}/audits`, {
        method: 'POST',
      })
      setRequest({
        id: queued.id,
        site_id: Number(selectedSiteId),
        status: queued.status,
        detail: queued.detail,
        results: null,
        created_at: new Date().toISOString(),
      })
      setPdfStatus(null)
      setPdfError(null)
    } catch (cause: unknown) {
      setError(requestError(cause))
    } finally {
      setQueueingAudit(false)
    }
  }

  async function generatePdf() {
    if (!requestId) return
    setQueueingPdf(true)
    setPdfError(null)
    try {
      const queued = await auditApi<{ status: AuditPdfStatus['status']; detail: string }>(
        `/api/audits/${requestId}/pdf`,
        { method: 'POST' },
      )
      setPdfStatus({ ...queued, download_url: null })
    } catch (cause: unknown) {
      setPdfError(requestError(cause))
    } finally {
      setQueueingPdf(false)
    }
  }

  async function downloadPdf() {
    if (!requestId) return
    setPdfError(null)
    try {
      const pdf = await auditBlob(`/api/audits/${requestId}/pdf/download`)
      const url = URL.createObjectURL(pdf)
      const link = document.createElement('a')
      link.href = url
      link.download = `shield-audit-${requestId.slice(0, 8)}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause: unknown) {
      setPdfError(requestError(cause))
    }
  }

  const selectedSite = sites.find((site) => String(site.id) === selectedSiteId)
  const result = request?.results

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Audit Reports</h1>
        <p className="text-sm text-slate-500">
          Register an authorized public website and run TLS, security-header, and Lighthouse performance audits.
        </p>
      </div>
      <ErrorBox message={error} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Add client website</h2>
          <p className="mt-1 text-sm text-slate-500">
            Authorized websites are audited monthly on the 1st at 9:00 AM Pakistan time. Private and reserved IP addresses are blocked.
          </p>
          <form className="mt-4 space-y-3" onSubmit={addSite}>
            <label className="block text-sm font-medium text-slate-700">
              Website name
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                value={siteName}
                onChange={(event) => setSiteName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Public website URL
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                type="url"
                placeholder="https://client.example"
                value={siteUrl}
                onChange={(event) => setSiteUrl(event.target.value)}
                maxLength={2048}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Assign to client
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                value={selectedClientId}
                onChange={(event) => setSelectedClientId(event.target.value)}
              >
                <option value="">Agency-owned website</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name} ({client.email})</option>
                ))}
              </select>
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-600">
              <input
                className="mt-1"
                type="checkbox"
                checked={authorizationConfirmed}
                onChange={(event) => setAuthorizationConfirmed(event.target.checked)}
                required
              />
              <span>I own this website or have permission to audit it.</span>
            </label>
            <Button type="submit" disabled={savingSite || !authorizationConfirmed}>
              {savingSite ? 'Adding website…' : 'Add website'}
            </Button>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Run an audit</h2>
          <p className="mt-1 text-sm text-slate-500">
            Checks certificate validity and six security headers. Redirects are not followed.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-56 flex-1 text-sm font-medium text-slate-700">
              Registered website
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                value={selectedSiteId}
                onChange={(event) => {
                  setSelectedSiteId(event.target.value)
                  setRequest(null)
                }}
                disabled={loadingSites || sites.length === 0}
              >
                {sites.map((site) => (
                  <option key={site.id} value={site.id}>{site.name} — {site.url}</option>
                ))}
              </select>
            </label>
            <Button onClick={runAudit} disabled={!selectedSiteId || queueingAudit}>
              {queueingAudit ? 'Queueing…' : 'Run now'}
            </Button>
          </div>
        </Card>
      </div>

      {loadingSites && <div className="flex justify-center py-8"><Spinner /></div>}
      {!loadingSites && sites.length === 0 && (
        <Empty title="No websites registered">Add a website above to request its first audit.</Empty>
      )}

      {request && (
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">Latest audit{selectedSite ? ` — ${selectedSite.name}` : ''}</h2>
              <p className="mt-1 break-all text-xs text-slate-500">Request {request.id}</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
              request.status === 'completed' ? 'bg-emerald-100 text-emerald-800'
                : request.status === 'failed' ? 'bg-red-100 text-red-800'
                  : 'bg-amber-100 text-amber-800'
            }`}>
              {request.status.replace('_', ' ')}
            </span>
          </div>

          {(request.status === 'queued' || request.status === 'running') && (
            <div className="mt-4 flex items-center gap-3 text-sm text-slate-600">
              <Spinner /> The audit is running. This page checks for the saved result automatically.
            </div>
          )}
          {request.detail && <p className="mt-3 text-sm text-slate-600">{request.detail}</p>}

          {request.status === 'completed' && (
            <section className="mt-4 rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Overall audit score</h3>
                  <p className="text-xs text-slate-500">Performance, SSL, and applicable security headers</p>
                </div>
                {request.overall_score !== null && request.overall_score !== undefined ? (
                  <div className="text-right">
                    <div className="text-2xl font-bold text-slate-900">{request.overall_score}/100</div>
                    <div className="text-sm font-semibold text-teal-700">Grade {request.grade ?? '—'}</div>
                  </div>
                ) : (
                  <span className="text-sm text-amber-700">Score unavailable: one or more audit components are missing.</span>
                )}
              </div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
                <div>Performance: <strong>{request.performance_score ?? '—'}</strong></div>
                <div>Security: <strong>{request.security_score ?? '—'}</strong></div>
                <div>SSL: <strong>{request.ssl_score ?? '—'}</strong></div>
                <div>Headers: <strong>{request.security_headers_score ?? '—'}</strong></div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                {pdfStatus?.status === 'completed' ? (
                  <Button type="button" onClick={downloadPdf}>Download PDF</Button>
                ) : (
                  <Button
                    type="button"
                    onClick={generatePdf}
                    disabled={queueingPdf || pdfStatus?.status === 'queued' || pdfStatus?.status === 'running'}
                  >
                    {queueingPdf || pdfStatus?.status === 'queued' || pdfStatus?.status === 'running'
                      ? 'Generating PDF…'
                      : pdfStatus?.status === 'failed' ? 'Retry PDF generation' : 'Generate PDF'}
                  </Button>
                )}
                {pdfStatus?.detail && pdfStatus.status === 'failed' && (
                  <span className="text-sm text-red-700">{pdfStatus.detail}</span>
                )}
              </div>
              {pdfError && <p className="mt-2 text-sm text-red-700">{pdfError}</p>}
            </section>
          )}

          {request.status === 'failed' && (
            <p className="mt-3 text-sm text-red-700">The audit could not complete. Check the error above and try again.</p>
          )}

          {result && (
            <div className="mt-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs uppercase text-slate-500">HTTP response</div>
                  <div className="mt-1 font-semibold">
                    {result.http.status_code ?? (result.http.reachable ? 'Received' : 'Unreachable')}
                  </div>
                  {result.http.error && <p className="mt-1 break-words text-xs text-red-700">{result.http.error}</p>}
                  {result.http.redirect_not_followed && <p className="mt-1 text-xs text-amber-700">Redirect was not followed.</p>}
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs uppercase text-slate-500">TLS certificate</div>
                  <div className={`mt-1 font-semibold ${result.ssl.valid === false ? 'text-red-700' : 'text-slate-900'}`}>
                    {!result.ssl.checked ? 'Not checked (HTTP URL)' : result.ssl.valid ? 'Valid' : 'Invalid'}
                    {result.ssl.days_remaining !== undefined && result.ssl.days_remaining !== null
                      ? ` · ${result.ssl.days_remaining} days left`
                      : ''}
                  </div>
                  {result.ssl.expires_at && <p className="mt-1 text-xs text-slate-600">Expires {new Date(result.ssl.expires_at).toLocaleString()}</p>}
                  {result.ssl.issuer && <p className="mt-1 text-xs text-slate-600">Issuer: {result.ssl.issuer}</p>}
                  {result.ssl.error && <p className="mt-1 break-words text-xs text-red-700">{result.ssl.error}</p>}
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs uppercase text-slate-500">Checked</div>
                  <div className="mt-1 font-semibold">{new Date(result.checked_at).toLocaleString()}</div>
                  <p className="mt-1 text-xs text-slate-600">Duration: {result.duration_ms} ms</p>
                </div>
              </div>

              {result.lighthouse && (
                <section>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">Lighthouse performance</h3>
                    {result.lighthouse.score !== null && (
                      <span className={`rounded-full px-3 py-1 text-sm font-semibold ${
                        result.lighthouse.score >= 90 ? 'bg-emerald-100 text-emerald-800'
                          : result.lighthouse.score >= 50 ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                      }`}>
                        Score {result.lighthouse.score}/100
                      </span>
                    )}
                  </div>
                  {result.lighthouse.error && (
                    <p className="mt-2 text-sm text-red-700">{result.lighthouse.error}</p>
                  )}
                  {!result.lighthouse.error && (
                    <p className="mt-2 text-xs text-slate-500">
                      Cross-origin requests are blocked for safety
                      {result.lighthouse.restricted_requests
                        ? ` (${result.lighthouse.restricted_requests} blocked).`
                        : '.'}
                    </p>
                  )}
                  {Object.keys(result.lighthouse.metrics).length > 0 && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {Object.entries(result.lighthouse.metrics).map(([id, metric]) => (
                        <div key={id} className="rounded-lg bg-slate-50 p-3">
                          <div className="text-xs text-slate-500">
                            {LIGHTHOUSE_METRIC_LABELS[id] ?? metric.title}
                          </div>
                          <div className="mt-1 font-semibold">
                            {metric.display_value ?? 'Unavailable'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {result.lighthouse.opportunities.length > 0 && (
                    <ul className="mt-3 space-y-2 text-sm text-slate-600">
                      {result.lighthouse.opportunities.map((opportunity) => (
                        <li key={opportunity.title} className="flex justify-between gap-3">
                          <span>{opportunity.title}</span>
                          {opportunity.display_value && (
                            <span className="shrink-0">{opportunity.display_value}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              <section>
                <h3 className="font-semibold">Security headers</h3>
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {Object.entries(result.security_headers).map(([name, check]) => (
                    <div key={name} className="grid gap-1 px-3 py-2 sm:grid-cols-[230px_120px_1fr]">
                      <span className="text-sm font-medium">{HEADER_LABELS[name] ?? name}</span>
                      <span className={`text-sm ${
                        check.pass === null ? 'text-slate-500'
                          : check.pass ? 'text-emerald-700' : 'text-red-700'
                      }`}>
                        {check.pass === null ? 'Not applicable' : check.pass ? 'Pass' : 'Needs attention'}
                      </span>
                      <span className="break-all text-xs text-slate-500">
                        {check.value ?? (check.pass ? 'Policy satisfied' : check.applicable ? 'Missing' : 'HTTPS only')}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </Card>
      )}

      {selectedSiteId && (
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                Score trends{selectedSite ? ` — ${selectedSite.name}` : ''}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Latest completed audit per month, for the last 12 months.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-500">
              <span>Overall <ChangeValue value={scoreChange(trendPoints, 'overall_score')} /></span>
              <span>Performance <ChangeValue value={scoreChange(trendPoints, 'performance_score')} /></span>
              <span>Security <ChangeValue value={scoreChange(trendPoints, 'security_score')} /></span>
            </div>
          </div>
          {trendError && <p className="mt-4 text-sm text-red-700">{trendError}</p>}
          {loadingTrends && <div className="flex justify-center py-8"><Spinner /></div>}
          {!loadingTrends && !trendError && !trendPoints.some((point) =>
            point.overall_score !== null
            || point.performance_score !== null
            || point.security_score !== null
          ) && (
            <p className="py-8 text-center text-sm text-slate-500">
              No completed scored audits are available for this period.
            </p>
          )}
          {!loadingTrends && !trendError && trendPoints.some((point) =>
            point.overall_score !== null
            || point.performance_score !== null
            || point.security_score !== null
          ) && (
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendPoints} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={20} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip labelFormatter={(value) => formatMonth(String(value))} />
                  <Line
                    type="monotone"
                    dataKey="overall_score"
                    name="Overall"
                    stroke="#0f766e"
                    strokeWidth={3}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="performance_score"
                    name="Performance"
                    stroke="#2563eb"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="security_score"
                    name="Security"
                    stroke="#c2410c"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
