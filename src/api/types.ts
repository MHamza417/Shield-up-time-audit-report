export type MonitorType = 'http' | 'tcp' | 'ssl'
export type Status = 'pending' | 'up' | 'down' | 'degraded' | 'paused' | 'unknown'

export interface RecentPoint { t: string; s: string; ms: number | null }

export interface Incident {
  id: number
  monitor_id: number
  monitor_name: string
  started_at: string
  resolved_at: string | null
  cause: string | null
  duration_sec: number
}

export interface Monitor {
  id: number
  name: string
  type: MonitorType
  target: string
  port: number | null
  interval_sec: number
  timeout_ms: number
  expected_status: string
  keyword: string | null
  slow_threshold_ms: number
  ssl_warn_days: number
  failure_threshold: number
  is_active: boolean
  is_public: boolean
  alert_email: string | null
  status: Status
  last_checked_at: string | null
  uptime_24h: number | null
  uptime_7d: number | null
  uptime_30d: number | null
  avg_response_ms_24h: number | null
  last_response_ms: number | null
  last_error: string | null
  ssl: { days_left: number; valid_to: string; issuer: string } | null
  recent: RecentPoint[]
  incidents?: Incident[]
}

export interface CheckResult {
  id: number
  checked_at: string
  status: 'up' | 'down' | 'degraded'
  response_ms: number | null
  http_code: number | null
  error_message: string | null
  ssl_days_left: number | null
}

export interface AlertChannel {
  id: number
  type: 'email' | 'sms'
  destination: string
  enabled: boolean
  created_at: string
}

export interface AlertLogEntry {
  id: number
  event: string
  message: string
  success: boolean
  error: string | null
  sent_at: string
  channel_type: string | null
  destination: string | null
}

export interface PublicStatus {
  title: string
  overall: 'operational' | 'degraded' | 'major_outage'
  updated_at: string
  services: {
    id: number
    name: string
    status: Status
    uptime_24h: number | null
    uptime_90d: number | null
    days: { day: string; total: number; down: number }[]
  }[]
  incidents: { id: number; service: string; started_at: string; resolved_at: string | null; duration_sec: number }[]
}

export interface AuditSite {
  id: number
  name: string
  url: string
  created_by: number
  client_id: number | null
  created_at: string
}

export interface AuditClient {
  id: number
  name: string
  email: string
  created_at: string
}

export interface ClientAudit {
  id: string
  site_id: number
  status: AuditRequestStatus
  detail: string | null
  created_at: string
  overall_score: number | null
  performance_score: number | null
  security_score: number | null
  ssl_score: number | null
  security_headers_score: number | null
  grade: string | null
  pdf_status: AuditPdfStatus['status'] | null
}

export interface AuditHeaderCheck {
  applicable: boolean
  present: boolean
  value: string | null
  pass: boolean | null
}

export interface AuditLighthouseMetric {
  title: string
  display_value: string | null
  numeric_value: number | null
}

export interface AuditLighthouseResult {
  score: number | null
  error?: string | null
  restricted_requests?: number
  metrics: Record<string, AuditLighthouseMetric>
  opportunities: { title: string; display_value: string | null }[]
}

export interface AuditTrendPoint {
  month: string
  overall_score: number | null
  performance_score: number | null
  security_score: number | null
  grade: string | null
  audited_at: string | null
}

export interface AuditSnapshot {
  url: string
  checked_at: string
  duration_ms: number
  http: {
    reachable: boolean
    status_code: number | null
    redirect_not_followed: boolean
    error: string | null
  }
  ssl: {
    checked: boolean
    valid: boolean | null
    issuer?: string | null
    not_before?: string
    expires_at?: string | null
    days_remaining?: number | null
    error: string | null
  }
  security_headers: Record<string, AuditHeaderCheck>
  lighthouse?: AuditLighthouseResult
}

export type AuditRequestStatus = 'queued' | 'running' | 'completed' | 'failed' | 'awaiting_engine'

export interface AuditRequest {
  id: string
  site_id: number
  status: AuditRequestStatus
  detail: string | null
  results: AuditSnapshot | null
  created_at: string
  overall_score?: number | null
  performance_score?: number | null
  security_score?: number | null
  ssl_score?: number | null
  security_headers_score?: number | null
  grade?: string | null
}

export interface AuditRequestCreated {
  id: string
  status: 'queued'
  detail: string
}

export interface AuditPdfStatus {
  status: 'queued' | 'running' | 'completed' | 'failed'
  detail: string | null
  download_url: string | null
}

export interface AuditBranding {
  company_name: string
  primary_color: string
  logo_mime: string | null
  logo_base64: string | null
  updated_at: string | null
}
