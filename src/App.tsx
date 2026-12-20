import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { auth } from './api/client'
import { Layout } from './components/Layout'
import Alerts from './pages/Alerts'
import Dashboard from './pages/Dashboard'
import Incidents from './pages/Incidents'
import Login from './pages/Login'
import MonitorForm from './pages/MonitorForm'
import StatusPage from './pages/StatusPage'
import Settings from './pages/Settings'
import Clients from './pages/Clients'
import ClientReports from './pages/ClientReports'

// Load chart-heavy pages on demand so their charting code does not inflate the initial bundle.
const MonitorDetail = lazy(() => import('./pages/MonitorDetail'))
const AuditReports = lazy(() => import('./pages/AuditReports'))

function Protected({ children, role }: { children: ReactNode; role: 'agency_user' | 'client' }) {
  if (!auth.token) return <Navigate to="/login" replace />
  if (role === 'client' && auth.role !== 'client') return <Navigate to="/" replace />
  if (role === 'agency_user' && auth.role === 'client') return <Navigate to="/client/reports" replace />
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/status" element={<StatusPage />} />
        <Route element={<Protected role="agency_user"><Layout /></Protected>}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/monitors/new" element={<MonitorForm />} />
          <Route path="/monitors/:id" element={<Suspense fallback={null}><MonitorDetail /></Suspense>} />
          <Route path="/monitors/:id/edit" element={<MonitorForm />} />
          <Route path="/incidents" element={<Incidents />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/reports" element={<Suspense fallback={null}><AuditReports /></Suspense>} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="/client/reports" element={<Protected role="client"><ClientReports /></Protected>} />
        <Route path="*" element={<Navigate to={auth.role === 'client' ? '/client/reports' : '/'} replace />} />
      </Routes>
    </BrowserRouter>
  )
}
