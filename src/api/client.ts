const API_URL = (
  import.meta.env.DEV ? (import.meta.env.VITE_API_URL ?? '') : ''
).replace(/\/$/, '')
const configuredAuditApiUrl = (import.meta.env.VITE_AUDIT_API_URL ?? '').trim()
const AUDIT_API_URL = (
  import.meta.env.DEV
    ? configuredAuditApiUrl
    : isLocalApiUrl(configuredAuditApiUrl) ? '' : configuredAuditApiUrl
).replace(/\/$/, '')
const TOKEN_KEY = 'uw_token'
const ROLE_KEY = 'uw_role'

export const auth = {
  get token() { return localStorage.getItem(TOKEN_KEY) },
  get role() { return localStorage.getItem(ROLE_KEY) ?? (localStorage.getItem(TOKEN_KEY) ? 'agency_user' : null) },
  set(token: string, role = 'agency_user') {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(ROLE_KEY, role)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(ROLE_KEY)
  },
}

export class ApiError extends Error {
  status: number
  details?: { field: string; message: string }[]
  constructor(status: number, message: string, details?: { field: string; message: string }[]) {
    super(message)
    this.status = status
    this.details = details
  }
}

function isLocalApiUrl(value: string): boolean {
  try {
    const hostname = new URL(value).hostname.replace(/^\[|\]$/g, '')
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  } catch {
    return false
  }
}

function requireAuditApi(): void {
  if (!AUDIT_API_URL) {
    throw new ApiError(0, 'The production Audit API URL is not configured. Deploy the Python Audit API and set VITE_AUDIT_API_URL.')
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  return request<T>(API_URL, path, options)
}

export async function auditApi<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  requireAuditApi()
  return request<T>(AUDIT_API_URL, path, options)
}

export async function auditBlob(path: string): Promise<Blob> {
  requireAuditApi()
  const headers: Record<string, string> = {}
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`

  let res: Response
  try {
    res = await fetch(AUDIT_API_URL + path, { headers })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. It may be starting up. Try again in a few seconds.')
  }

  if (res.status === 401) {
    auth.clear()
    if (!location.pathname.startsWith('/login')) location.assign('/login')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const detail = typeof data.detail === 'string' ? data.detail : data.error
    throw new ApiError(res.status, detail ?? `Request failed (${res.status})`, data.details)
  }
  return res.blob()
}

async function request<T>(
  baseUrl: string,
  path: string,
  options: { method?: string; body?: unknown },
): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`

  let res: Response
  try {
    res = await fetch(baseUrl + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. It may be starting up. Try again in a few seconds.')
  }

  if (res.status === 401 && path !== '/api/auth/login') {
    auth.clear()
    if (!location.pathname.startsWith('/login')) location.assign('/login')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : data.error
    throw new ApiError(res.status, detail ?? `Request failed (${res.status})`, data.details)
  }
  return data as T
}
