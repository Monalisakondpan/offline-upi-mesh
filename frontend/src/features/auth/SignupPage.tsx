import { ArrowRight, Info } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SecretField, TextField } from '../../components/ui/Field'
import { homeFor, isExpired, useAuth } from '../../store/auth'
import { AuthLayout } from './AuthLayout'
import { DEMO_ACCOUNTS } from './demoAccounts'
import { strength, validate, type SignupForm } from './signupRules'

export function SignupPage() {
  const session = useAuth((s) => s.session)
  const navigate = useNavigate()
  const [form, setForm] = useState<SignupForm>({ fullName: '', username: '', password: '', pin: '' })
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState(false)

  if (session && !isExpired(session)) return <Navigate to={homeFor(session.role)} replace />

  const errors = tried ? validate(form) : {}
  const set = (k: keyof SignupForm) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setDone(false)
  }
  const level = strength(form.password)

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    // No request is sent: the notice below explains why.
    setDone(Object.keys(validate(form)).length === 0)
  }

  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold text-ink">Create your account</h1>
      <p className="mt-2 text-sm text-muted">Pick a username and you get a UPI ID to send and receive money.</p>

      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <TextField
          label="Full name"
          autoComplete="name"
          autoFocus
          value={form.fullName}
          onChange={set('fullName')}
          error={errors.fullName}
          required
        />
        <TextField
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={form.username}
          onChange={set('username')}
          hint={form.username ? `Your UPI ID will be ${form.username}@demo` : 'Lowercase letters and digits.'}
          error={errors.username}
          required
        />
        <SecretField
          label="Password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          hint={level ? `Strength: ${level}` : 'At least 8 characters, with a letter and a number.'}
          error={errors.password}
          required
        />
        <SecretField
          label="UPI PIN"
          autoComplete="off"
          inputMode="numeric"
          maxLength={4}
          value={form.pin}
          onChange={set('pin')}
          hint="4 digits. You enter it to approve each payment."
          error={errors.pin}
          required
        />
        <Button type="submit" className="w-full">
          Create account <ArrowRight className="size-4" aria-hidden />
        </Button>
      </form>

      <div role="status" className="mt-6 empty:hidden">
        {done && (
          <section className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Info className="size-4 text-info-text" aria-hidden /> Sign-up is turned off in this demo
            </h2>
            <p className="mt-2 text-xs text-muted">
              Your details look good, but nothing was saved. In real UPI, your bank opens the account after identity
              (KYC) checks. Try a ready-made account instead:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.username}
                  type="button"
                  onClick={() => navigate('/login', { state: { demo: d.username } })}
                  className="rounded-full border border-line bg-raised px-3 py-1.5 text-xs font-medium text-ink hover:border-accent"
                >
                  Sign in as {d.label} <span className="text-muted">· {d.note}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
