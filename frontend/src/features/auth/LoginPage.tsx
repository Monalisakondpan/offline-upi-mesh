import { useMutation } from '@tanstack/react-query'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SecretField, TextField } from '../../components/ui/Field'
import { ErrorNote } from '../../components/ui/States'
import { api } from '../../lib/api'
import type { LoginResponse } from '../../lib/types'
import { homeFor, isExpired, useAuth } from '../../store/auth'
import { AuthLayout } from './AuthLayout'
import { DEMO_ACCOUNTS, type DemoUsername } from './demoAccounts'

export function LoginPage() {
  const session = useAuth((s) => s.session)
  const signIn = useAuth((s) => s.signIn)
  const navigate = useNavigate()
  const state = useLocation().state as { from?: string; demo?: DemoUsername } | null
  const from = state?.from
  // Arriving from the create-account page with a demo account picked fills the form.
  const picked = DEMO_ACCOUNTS.find((d) => d.username === state?.demo)
  const [username, setUsername] = useState<string>(picked?.username ?? '')
  const [password, setPassword] = useState<string>(picked?.password ?? '')

  const login = useMutation({
    mutationFn: () =>
      api<LoginResponse>('/api/auth/login', { method: 'POST', body: { username: username.trim(), password }, anonymous: true }),
    onSuccess: (r) => {
      signIn(r)
      navigate(from && !(r.role === 'USER' && from.startsWith('/admin')) ? from : homeFor(r.role), { replace: true })
    },
  })

  if (session && !isExpired(session)) return <Navigate to={homeFor(session.role)} replace />

  function submit(e: FormEvent) {
    e.preventDefault()
    if (username.trim() && password) login.mutate()
  }

  return (
    <AuthLayout>
          <h1 className="text-3xl font-bold text-ink">Welcome back</h1>
          <p className="mt-2 text-sm text-muted">Sign in to send money and follow it across the mesh.</p>

          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <TextField
              label="Username"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <SecretField
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {login.isError && <ErrorNote>{login.error.message}</ErrorNote>}
            <Button type="submit" className="w-full" loading={login.isPending} disabled={!username.trim() || !password}>
              Sign in <ArrowRight className="size-4" aria-hidden />
            </Button>
          </form>

          <section className="mt-8 rounded-2xl border border-dashed border-line p-4" aria-labelledby="demo-title">
            <h2 id="demo-title" className="flex items-center gap-2 font-sans text-xs font-semibold tracking-wide text-muted uppercase">
              <ShieldCheck className="size-4" aria-hidden /> Demo accounts
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.username}
                  type="button"
                  onClick={() => {
                    setUsername(d.username)
                    setPassword(d.password)
                    login.reset()
                  }}
                  className="rounded-full border border-line bg-raised px-3 py-1.5 text-xs font-medium text-ink hover:border-accent"
                >
                  {d.label} <span className="text-muted">· {d.note}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Fills the form for you. The UPI PIN for every user is 1234.</p>
          </section>

          <p className="mt-6 text-center text-sm text-muted">
            New here?{' '}
            <Link to="/signup" className="font-medium text-accent hover:underline">
              Create an account
            </Link>
          </p>
    </AuthLayout>
  )
}
