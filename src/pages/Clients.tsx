import { useEffect, useState, type FormEvent } from 'react'
import { auditApi } from '../api/client'
import type { AuditClient } from '../api/types'
import { Button, Card, Empty, ErrorBox, Spinner } from '../components/ui'

export default function Clients() {
  const [clients, setClients] = useState<AuditClient[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    auditApi<AuditClient[]>('/api/clients')
      .then((items) => { if (active) setClients(items) })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load client accounts.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function addClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const created = await auditApi<AuditClient>('/api/clients', {
        method: 'POST',
        body: { name: name.trim(), email: email.trim(), password },
      })
      setClients((current) => [created, ...current])
      setName('')
      setEmail('')
      setPassword('')
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Client account could not be created.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Clients</h1>
        <p className="text-sm text-slate-500">Create client logins, then assign each authorized website to its client in Audit Reports.</p>
      </div>
      <ErrorBox message={error} />
      <Card className="max-w-2xl p-5">
        <h2 className="font-semibold">Add client account</h2>
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={addClient}>
          <label className="text-sm font-medium text-slate-700">
            Client name
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Email / login
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">
            Temporary password
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={12}
              maxLength={72}
              required
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">At least 12 characters. Share it with the client securely.</span>
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create client'}</Button>
          </div>
        </form>
      </Card>
      {loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : clients.length === 0 ? (
        <Empty title="No clients yet">Add the first client account above.</Empty>
      ) : (
        <Card className="divide-y divide-slate-100">
          {clients.map((client) => (
            <div key={client.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
              <span className="font-medium text-slate-800">{client.name}</span>
              <span className="text-sm text-slate-500">{client.email}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
