import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { LoginPage } from './features/auth/LoginPage'
import { SignupPage } from './features/auth/SignupPage'
import { AssistantPage } from './features/assistant/AssistantPage'
import { MeshPage } from './features/mesh/MeshPage'
import { SendPage } from './features/pay/SendPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { HistoryPage } from './features/transactions/HistoryPage'
import { TransactionDetailPage } from './features/transactions/TransactionDetailPage'
import { HomePage } from './pages/HomePage'
import { NotFound } from './pages/NotFound'
import { RequireAuth, RequireRole } from './routes/guards'

// Admin pages carry the chart library: loaded only when an admin opens them,
// so users never download it.
const OverviewPage = lazy(() => import('./features/admin/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const AccountsPage = lazy(() => import('./features/admin/AccountsPage').then((m) => ({ default: m.AccountsPage })))
const PipelinePage = lazy(() => import('./features/admin/PipelinePage').then((m) => ({ default: m.PipelinePage })))

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route element={<RequireRole role="USER" />}>
            <Route index element={<HomePage />} />
            <Route path="pay" element={<SendPage />} />
            <Route path="history" element={<HistoryPage />} />
          </Route>
          <Route element={<RequireRole role="ADMIN" />}>
            <Route path="admin" element={<OverviewPage />} />
            <Route path="admin/payments" element={<HistoryPage />} />
            <Route path="admin/accounts" element={<AccountsPage />} />
            <Route path="admin/pipeline" element={<PipelinePage />} />
          </Route>
          {/* Both roles: a user sees their own payments (404 otherwise), an admin any. */}
          <Route path="history/:id" element={<TransactionDetailPage />} />
          <Route path="mesh" element={<MeshPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
