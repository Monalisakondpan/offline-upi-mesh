import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { LoginPage } from './features/auth/LoginPage'
import { ComingSoon } from './pages/ComingSoon'
import { HomePage } from './pages/HomePage'
import { NotFound } from './pages/NotFound'
import { RequireAuth, RequireRole } from './routes/guards'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route element={<RequireRole role="USER" />}>
            <Route index element={<HomePage />} />
            <Route path="pay" element={<ComingSoon title="Send money" part="F3" text="A payment form, then a live animation of your encrypted packet hopping phone to phone until it settles." />} />
            <Route path="history" element={<ComingSoon title="History" part="F2" text="Every payment with search, filters and status badges." />} />
            <Route path="history/:id" element={<ComingSoon title="Payment detail" part="F2" text="A timeline of what happened to one payment and the route it took." />} />
          </Route>
          <Route element={<RequireRole role="ADMIN" />}>
            <Route path="admin" element={<ComingSoon title="Overview" part="F4" text="Live charts: payments per second, settled vs rejected, queue size." />} />
            <Route path="admin/accounts" element={<ComingSoon title="Accounts" part="F4" text="All accounts, balances, and unlocking a locked UPI PIN." />} />
            <Route path="admin/pipeline" element={<ComingSoon title="Pipeline" part="F4" text="Queue health, failed messages and reconciliation." />} />
          </Route>
          <Route path="mesh" element={<ComingSoon title="Mesh" part="F3" text="The phones of the mesh and the packets they carry, updated live." />} />
          <Route path="assistant" element={<ComingSoon title="Assistant" part="F5" text="Chat with the AI assistant about your payments." />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
