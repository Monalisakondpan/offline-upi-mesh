import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, KeyRound, LockKeyhole, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { SecretField } from '../../components/ui/Field'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { api, ApiError } from '../../lib/api'
import { formatDateTime, initials } from '../../lib/format'
import type { LoginResponse, Profile } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { useToasts } from '../../store/toasts'
import { PASSWORD_RULE, passwordOk, strength } from '../auth/signupRules'

export function ProfilePage() {
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: ({ signal }) => api<Profile>('/api/me/profile', { signal }),
  })

  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details, password and UPI PIN." />
      {profile.isPending ? (
        <Spinner label="Loading your profile" />
      ) : profile.isError ? (
        <ErrorNote>{profile.error.message}</ErrorNote>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.3fr]">
          <Details p={profile.data} />
          <div className="space-y-5">
            {!profile.data.canChangeCredentials && (
              <div role="note" className="flex items-start gap-3 rounded-2xl border border-info/40 bg-info/10 p-4 text-sm text-ink">
                <Info className="mt-0.5 size-4 shrink-0 text-info-text" aria-hidden />
                <span>
                  This is a shared demo account, so its password and PIN stay as published for everyone trying the demo.
                  To try these forms, sign out and <span className="font-semibold">create your own account</span>.
                </span>
              </div>
            )}
            <PasswordForm disabled={!profile.data.canChangeCredentials} />
            {profile.data.vpa && <PinForm disabled={!profile.data.canChangeCredentials} />}
          </div>
        </div>
      )}
    </>
  )
}

function Details({ p }: { p: Profile }) {
  const name = p.holderName ?? p.username
  return (
    <Card className="bg-raised p-7">
      <div className="flex items-center gap-4">
        <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-accent text-lg font-bold text-on-accent">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-bold text-ink">{name}</p>
          <p className="truncate text-sm text-muted">@{p.username}</p>
        </div>
      </div>
      <dl className="mt-6 space-y-3 text-sm">
        <Row label="UPI ID">{p.vpa ?? '—'}</Row>
        <Row label="Role">{p.role === 'ADMIN' ? 'Administrator' : 'Account holder'}</Row>
        <Row label="Member since">{formatDateTime(p.memberSince)}</Row>
      </dl>
    </Card>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </div>
  )
}

/** Turns a refused change into a message under the right field, or a general one. */
function fieldFor(error: unknown, map: Record<string, 'current' | 'next'>): { field?: 'current' | 'next'; message: string } | null {
  if (!error) return null
  if (error instanceof ApiError) return { field: map[error.code], message: error.message }
  return { message: 'Something went wrong. Try again.' }
}

function PasswordForm({ disabled }: { disabled: boolean }) {
  const signIn = useAuth((s) => s.signIn)
  const toast = useToasts((s) => s.push)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [tried, setTried] = useState(false)

  const change = useMutation({
    mutationFn: () => api<LoginResponse>('/api/me/password', { method: 'POST', body: { currentPassword: current, newPassword: next } }),
    onSuccess: (r) => {
      signIn(r) // the old token was revoked with all other sessions
      setCurrent('')
      setNext('')
      setConfirm('')
      setTried(false)
      toast({ tone: 'ok', title: 'Password changed', text: 'You were signed out everywhere else.' })
    },
  })

  const errors = {
    current: !current ? 'Enter your current password.' : undefined,
    next: !passwordOk(next) ? PASSWORD_RULE : next === current ? 'Choose a password different from your current one.' : undefined,
    confirm: confirm !== next ? 'The two new passwords do not match.' : undefined,
  }
  const server = fieldFor(change.error, { wrong_password: 'current', same_password: 'next' })
  const level = strength(next)

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (errors.current || errors.next || errors.confirm) return
    change.mutate()
  }

  function edit(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      if (change.isError) change.reset()
    }
  }

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <KeyRound className="size-5 text-accent" aria-hidden /> Change password
      </h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
          <SecretField label="Current password" autoComplete="current-password" value={current}
            onChange={(e) => edit(setCurrent)(e.target.value)}
            error={(tried && errors.current) || (server?.field === 'current' ? server.message : undefined)} />
          <SecretField label="New password" autoComplete="new-password" value={next}
            onChange={(e) => edit(setNext)(e.target.value)}
            hint={level ? `Strength: ${level}` : PASSWORD_RULE}
            error={(tried && errors.next) || (server?.field === 'next' ? server.message : undefined)} />
          <SecretField label="Confirm new password" autoComplete="new-password" value={confirm}
            onChange={(e) => edit(setConfirm)(e.target.value)}
            error={tried ? errors.confirm : undefined} />
          {server && !server.field && <ErrorNote>{server.message}</ErrorNote>}
          <p className="text-xs text-muted">Changing it signs you out on every other device.</p>
          <Button type="submit" loading={change.isPending}>Change password</Button>
        </fieldset>
      </form>
    </Card>
  )
}

function PinForm({ disabled }: { disabled: boolean }) {
  const queryClient = useQueryClient()
  const toast = useToasts((s) => s.push)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [tried, setTried] = useState(false)

  const change = useMutation({
    mutationFn: () => api('/api/me/pin', { method: 'POST', body: { currentPin: current, newPin: next } }),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      setTried(false)
      toast({ tone: 'ok', title: 'UPI PIN changed', text: 'Use the new PIN for your next payment.' })
    },
    // A wrong PIN changes the attempt count (or locks the PIN): refresh the account.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['me'] }),
  })

  const errors = {
    current: !/^\d{4,6}$/.test(current) ? 'Enter your current UPI PIN.' : undefined,
    next: !/^\d{4}$/.test(next) ? 'The new UPI PIN is exactly 4 digits.' : next === current ? 'Choose a PIN different from your current one.' : undefined,
    confirm: confirm !== next ? 'The two new PINs do not match.' : undefined,
  }
  const server = fieldFor(change.error, { wrong_pin: 'current', same_pin: 'next' })
  const digits = (set: (v: string) => void) => (v: string) => {
    set(v.replace(/\D/g, ''))
    if (change.isError) change.reset()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (errors.current || errors.next || errors.confirm) return
    change.mutate()
  }

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <LockKeyhole className="size-5 text-accent" aria-hidden /> Change UPI PIN
      </h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
          <SecretField label="Current UPI PIN" inputMode="numeric" autoComplete="off" maxLength={6} value={current}
            onChange={(e) => digits(setCurrent)(e.target.value)}
            error={(tried && errors.current) || (server?.field === 'current' ? server.message : undefined)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SecretField label="New UPI PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={next}
              onChange={(e) => digits(setNext)(e.target.value)}
              error={(tried && errors.next) || (server?.field === 'next' ? server.message : undefined)} />
            <SecretField label="Confirm new PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={confirm}
              onChange={(e) => digits(setConfirm)(e.target.value)}
              error={tried ? errors.confirm : undefined} />
          </div>
          {server && !server.field && <ErrorNote>{server.message}</ErrorNote>}
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <UserRound className="size-3.5" aria-hidden /> Wrong current PINs count towards the lock, just like in a payment.
          </p>
          <Button type="submit" loading={change.isPending}>Change PIN</Button>
        </fieldset>
      </form>
    </Card>
  )
}
