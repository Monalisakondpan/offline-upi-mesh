import { useQuery } from '@tanstack/react-query'
import { Check, Copy, Lock, Network, ReceiptText, Send, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '../components/ui/Card'
import { ErrorNote, PageHeader, Spinner } from '../components/ui/States'
import { formatINR } from '../lib/format'
import { meQuery } from '../lib/queries'

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function HomePage() {
  const me = useQuery(meQuery)
  const [copied, setCopied] = useState(false)

  if (me.isPending) return <Spinner label="Loading your account" />
  if (me.isError) return <ErrorNote>{me.error.message}</ErrorNote>

  const account = me.data.account
  const name = account?.holderName.split(' ')[0] ?? me.data.username

  async function copyVpa() {
    if (!account) return
    await navigator.clipboard?.writeText(account.vpa)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <>
      <PageHeader title={`${greeting()}, ${name}`} subtitle="Here is your account at a glance." />

      {account?.pinLocked && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn-text">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Your UPI PIN is locked after too many wrong attempts. An administrator can unlock it.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="relative overflow-hidden bg-raised p-7">
          <div className="flex items-center gap-2 text-sm text-muted">
            <Wallet className="size-4" aria-hidden /> Available balance
          </div>
          <p className="mt-3 font-display text-5xl font-bold text-ink" data-testid="balance">
            {account ? formatINR(account.balance) : '—'}
          </p>
          {account && (
            <button
              type="button"
              onClick={copyVpa}
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink hover:border-accent"
              aria-label={`Copy UPI ID ${account.vpa}`}
            >
              <span className="font-medium">{account.vpa}</span>
              {copied ? <Check className="size-4 text-accent" aria-hidden /> : <Copy className="size-4 text-muted" aria-hidden />}
            </button>
          )}
          <span aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full border-[28px] border-accent/15" />
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-ink">Quick actions</h2>
          <ul className="mt-4 space-y-2">
            {[
              { to: '/pay', icon: Send, title: 'Send money', text: 'Pay someone, even offline' },
              { to: '/history', icon: ReceiptText, title: 'History', text: 'Every payment and its status' },
              { to: '/mesh', icon: Network, title: 'Watch the mesh', text: 'See packets hop between phones' },
            ].map(({ to, icon: Icon, title, text }) => (
              <li key={to}>
                <Link to={to} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-raised">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-raised text-accent">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink">{title}</span>
                    <span className="block text-xs text-muted">{text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
