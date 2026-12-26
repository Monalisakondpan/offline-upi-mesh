import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SecretField, TextField } from '../../components/ui/Field'
import { ErrorNote } from '../../components/ui/States'
import { api, ApiError } from '../../lib/api'
import type { LoginResponse } from '../../lib/types'
import { homeFor, isExpired, useAuth } from '../../store/auth'
import { AuthLayout } from './AuthLayout'
import { strength, validate, type SignupForm } from './signupRules'

export function SignupPage() {
  const session = useAuth((s) => s.session)
  const signIn = useAuth((s) => s.signIn)
  const navigate = useNavigate()
  const [form, setForm] = useState<SignupForm>({ fullName: '', username: '', password: '', pin: '' })
  const [tried, setTried] = useState(false)

  const register = useMutation({
    mutationFn: () =>
      api<LoginResponse>('/api/auth/register', {
        method: 'POST',
        body: { ...form, fullName: form.fullName.trim() },
        anonymous: true,
      }),
    // The server signs the new user in straight away, like a login.
    onSuccess: (r) => {
      signIn(r)
      navigate(homeFor(r.role), { replace: true })
    },
  })

  if (session && !isExpired(session)) return <Navigate to={homeFor(session.role)} replace />

  const err = register.error
  const takenMessage = err instanceof ApiError && err.code === 'username_taken' ? err.message : undefined
  const errors = tried ? validate(form) : {}
  if (takenMessage && !errors.username) errors.username = takenMessage
  const set = (k: keyof SignupForm) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    if (register.isError) register.reset()
  }
  const level = strength(form.password)

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (Object.keys(validate(form)).length === 0) register.mutate()
  }

  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold text-ink">Create your account</h1>
      <p className="mt-2 text-sm text-muted">
        Pick a username and you get a UPI ID, with ₹5,000 of demo money to send.
      </p>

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
        {err && !takenMessage && <ErrorNote>{err.message}</ErrorNote>}
        <Button type="submit" className="w-full" loading={register.isPending}>
          Create account <ArrowRight className="size-4" aria-hidden />
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
