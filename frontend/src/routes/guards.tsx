import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../lib/types'
import { homeFor, isExpired, useAuth } from '../store/auth'

/** Signed-in users only. Signs out when the token's lifetime runs out. */
export function RequireAuth() {
  const session = useAuth((s) => s.session)
  const signOut = useAuth((s) => s.signOut)
  const location = useLocation()
  const expired = isExpired(session)

  useEffect(() => {
    if (session && expired) signOut()
  }, [session, expired, signOut])

  useEffect(() => {
    if (!session || expired) return
    const t = window.setTimeout(signOut, session.expiresAt - Date.now())
    return () => window.clearTimeout(t)
  }, [session, expired, signOut])

  if (!session || expired) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Only the given role; anyone else is sent to their own home page. */
export function RequireRole({ role }: { role: Role }) {
  const session = useAuth((s) => s.session)
  if (session && session.role !== role) return <Navigate to={homeFor(session.role)} replace />
  return <Outlet />
}
