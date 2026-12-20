import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { auditApi, auditBlob, auth } from '../api/client'
import type { AuditSite, ClientAudit } from '../api/types'
import { Button, Card, Empty, ErrorBox, Spinner } from '../components/ui'

interface SiteReports {
  site: AuditSite
  audits: ClientAudit[]
}

export default function ClientReports() {
  const navigate = useNavigate()
  const [reports, setReports] = useState<SiteReports[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadReports() {
      try {
        const sites = await auditApi<AuditSite[]>('/api/sites')
        const results = await Promise.all(sites.map(async (site) => ({
          site,
          audits: await auditApi<ClientAudit[]>(`/api/sites/${site.id}/audits`),
        })))
        if (active) setReports(results)
      } catch (cause: unknown) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load your audit reports.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadReports()
    return () => { active = false }
  }, [])

  async function downloadPdf(auditId: string) {
    setDownloading(auditId)
    setError(null)
    try {
      const pdf = await auditBlob(`/api/audits/${auditId}/pdf/download`)
      const url = URL.createObjectURL(pdf)
      const link = document.createElement('a')
      link.href = url
      link.download = `shield-audit-${auditId.slice(0, 8)}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be downloaded.')
    } finally {
      setDownloading(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Your audit reports</h1>
          <p className="text-sm text-slate-500">Only websites and audit reports assigned to your client account are shown here.</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => { auth.clear(); navigate('/login') }}
        >
          Log out
        </Button>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : reports.length === 0 ? (
        <Empty title="No websites assigned">Your agency has not assigned any websites to this account yet.</Empty>
      ) : (
        reports.map(({ site, audits }) => (
          <Card key={site.id} className="overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold">{site.name}</h2>
              <p className="break-all text-sm text-slate-500">{site.url}</p>
            </div>
            {audits.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">No audits are available yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {audits.map((audit) => (
                  <div key={audit.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-medium text-slate-800">
                        {new Date(audit.created_at).toLocaleString()} · {audit.status.replace('_', ' ')}
                      </p>
                      {audit.status === 'completed' ? (
                        <p className="mt-1 text-sm text-slate-600">
                          Score {audit.overall_score ?? '—'}/100 · Grade {audit.grade ?? '—'}
                          {' · '}Performance {audit.performance_score ?? '—'}
                          {' · '}Security {audit.security_score ?? '—'}
                        </p>
                      ) : audit.detail ? (
                        <p className="mt-1 text-sm text-slate-500">{audit.detail}</p>
                      ) : null}
                    </div>
                    {audit.pdf_status === 'completed' && (
                      <Button type="button" variant="secondary" disabled={downloading === audit.id} onClick={() => downloadPdf(audit.id)}>
                        {downloading === audit.id ? 'Downloading…' : 'Download PDF'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  )
}
