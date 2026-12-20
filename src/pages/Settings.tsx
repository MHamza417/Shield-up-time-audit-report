import { useEffect, useState, type FormEvent, type ChangeEvent } from 'react'
import { auditApi } from '../api/client'
import type { AuditBranding } from '../api/types'
import { Button, Card, ErrorBox, Spinner } from '../components/ui'

export default function Settings() {
  const [companyName, setCompanyName] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#0F766E')
  const [logoMime, setLogoMime] = useState<string | null>(null)
  const [logoBase64, setLogoBase64] = useState<string | null>(null)
  const [clearLogo, setClearLogo] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    auditApi<AuditBranding>('/api/settings/branding')
      .then((branding) => {
        if (!active) return
        setCompanyName(branding.company_name)
        setPrimaryColor(branding.primary_color)
        setLogoMime(branding.logo_mime)
        setLogoBase64(branding.logo_base64)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load branding settings.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function chooseLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(null)
    setSuccess(null)
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setError('Choose a PNG or JPEG logo.')
      return
    }
    if (file.size > 1024 * 1024) {
      setError('Logo must be at most 1 MB.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result
      if (typeof dataUrl !== 'string' || !dataUrl.includes(',')) {
        setError('The selected logo could not be read.')
        return
      }
      setLogoBase64(dataUrl.slice(dataUrl.indexOf(',') + 1))
      setLogoMime(file.type)
      setClearLogo(false)
    }
    reader.onerror = () => setError('The selected logo could not be read.')
    reader.readAsDataURL(file)
  }

  async function saveBranding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const saved = await auditApi<AuditBranding>('/api/settings/branding', {
        method: 'PUT',
        body: {
          company_name: companyName.trim(),
          primary_color: primaryColor,
          logo_base64: clearLogo ? null : logoBase64,
          clear_logo: clearLogo,
        },
      })
      setCompanyName(saved.company_name)
      setPrimaryColor(saved.primary_color)
      setLogoMime(saved.logo_mime)
      setLogoBase64(saved.logo_base64)
      setClearLogo(false)
      setSuccess('Branding settings saved.')
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Branding settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Report branding</h1>
        <p className="text-sm text-slate-500">Customize the company name, logo, and accent color on generated audit PDFs.</p>
      </div>
      <ErrorBox message={error} />
      {success && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</p>}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : (
        <Card className="max-w-2xl p-5">
          <form className="space-y-4" onSubmit={saveBranding}>
            <label className="block text-sm font-medium text-slate-700">
              Company name
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Primary color
              <div className="mt-1 flex items-center gap-3">
                <input
                  aria-label="Primary brand color"
                  className="h-10 w-14 rounded border border-slate-300 p-1"
                  type="color"
                  value={primaryColor}
                  onChange={(event) => setPrimaryColor(event.target.value.toUpperCase())}
                />
                <span className="font-mono text-sm text-slate-600">{primaryColor}</span>
              </div>
            </label>
            <div>
              <label className="block text-sm font-medium text-slate-700" htmlFor="brand-logo">Agency logo</label>
              <input
                id="brand-logo"
                className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700"
                type="file"
                accept="image/png,image/jpeg"
                onChange={chooseLogo}
              />
              <p className="mt-1 text-xs text-slate-500">PNG or JPEG, maximum 1 MB.</p>
              {logoBase64 && !clearLogo && (
                <div className="mt-3 flex items-center gap-3">
                  <img
                    className="max-h-20 max-w-48 rounded border border-slate-200 object-contain p-1"
                    src={`data:${logoMime ?? 'image/png'};base64,${logoBase64}`}
                    alt="Current agency logo preview"
                  />
                  <Button type="button" variant="secondary" onClick={() => { setLogoBase64(null); setLogoMime(null); setClearLogo(true) }}>
                    Remove logo
                  </Button>
                </div>
              )}
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save branding'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}
