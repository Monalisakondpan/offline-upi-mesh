import { useMutation } from '@tanstack/react-query'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SecretField, TextField } from '../../components/ui/Field'
import { Logo } from '../../components/ui/Logo'
import { ErrorNote } from '../../components/ui/States'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { api } from '../../lib/api'
import type { LoginResponse } from '../../lib/types'
import { homeFor, isExpired, useAuth } from '../../store/auth'
import { MeshArt } from './MeshArt'

/** Demo accounts seeded by the backend (see README). One click fills the form. */
const DEMO = [
  { username: 'alice', password: 'demo1234', label: 'Alice', note: 'user' },
  { username: 'bob', password: 'demo1234', label: 'Bob', note: 'user' },
  { username: 'admin', password: 'admin1234', label: 'Admin', note: 'operator' },
]

export function LoginPage() {
  const session = useAuth((s) => s.session)
  const signIn = useAuth((s) => s.signIn)
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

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
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-surface p-12 lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <div className="relative z-10 max-w-md">
          <h2 className="text-4xl leading-tight font-bold text-ink">
            Payments that travel <span className="text-accent">phone to phone</span>, even without internet.
          </h2>
          <p className="mt-4 text-muted">
            Your payment is encrypted on your phone, hops across nearby devices over Bluetooth, and settles the moment
            any of them finds a signal.
          </p>
        </div>
        <MeshArt className="absolute -right-24 bottom-0 w-[38rem] opacity-80" />
        <p className="relative z-10 text-xs text-muted">A portfolio demo. No real money moves.</p>
      </aside>

      <main className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <span className="lg:invisible">
            <Logo />
          </span>
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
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
              {DEMO.map((d) => (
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
        </div>
      </main>
    </div>
  )
}
