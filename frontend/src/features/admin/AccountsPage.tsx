import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Lock, LockOpen, Scale, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { api } from '../../lib/api'
import { formatDateTime, formatINR } from '../../lib/format'
import type { Account, ReconcileReport } from '../../lib/types'
import { useToasts } from '../../store/toasts'
import { BalanceChart } from './charts'
import { accountsQuery } from './queries'

export function AccountsPage() {
  const queryClient = useQueryClient()
  const push = useToasts((s) => s.push)
  const accounts = useQuery(accountsQuery)

  const unlock = useMutation({
    mutationFn: (vpa: string) => api<Account>(`/api/admin/accounts/${encodeURIComponent(vpa)}/unlock-pin`, { method: 'POST' }),
    onSuccess: (a) => {
      push({ tone: 'ok', title: `${a.holderName}'s UPI PIN is unlocked`, text: 'They can pay again with their PIN.' })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'accounts'] })
    },
    onError: (e) => push({ tone: 'bad', title: 'Could not unlock the PIN', text: e.message }),
  })
  const reconcile = useMutation({ mutationFn: () => api<ReconcileReport>('/api/admin/reconcile', { method: 'POST' }) })

  return (
    <>
      <PageHeader title="Accounts" subtitle="Balances, UPI PIN locks, and a check that the ledger adds up." />
      {accounts.isPending ? <Spinner label="Loading accounts" /> : accounts.isError ? <ErrorNote>{accounts.error.message}</ErrorNote> : (
        <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-2 sm:p-3">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="px-3 pt-2 pb-3 text-left text-lg font-bold text-ink">All accounts</caption>
                <thead className="text-left text-xs text-muted">
                  <tr><th className="px-3 py-2 font-medium">Holder</th><th className="px-3 py-2 text-right font-medium">Balance</th><th className="px-3 py-2 font-medium">UPI PIN</th><th className="px-3 py-2"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {accounts.data.map((a) => (
                    <tr key={a.vpa}>
                      <td className="px-3 py-3"><span className="block font-semibold text-ink">{a.holderName}</span><span className="text-xs text-muted">{a.vpa}</span></td>
                      <td className="px-3 py-3 text-right text-ink tabular-nums">{formatINR(a.balance)}</td>
                      <td className="px-3 py-3">
                        {a.pinLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-bad px-2.5 py-0.5 text-xs font-semibold text-[#16131f]"><Lock className="size-3.5" aria-hidden /> Locked</span>
                        ) : (
                          <span className="text-xs text-muted">OK{a.pinFailedAttempts > 0 && ` · ${a.pinFailedAttempts} wrong ${a.pinFailedAttempts === 1 ? 'try' : 'tries'}`}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {a.pinLocked && (
                          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => unlock.mutate(a.vpa)} loading={unlock.isPending && unlock.variables === a.vpa}>
                            <LockOpen className="size-3.5" aria-hidden /> Unlock PIN
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="px-3 pt-2 pb-2 text-xs text-muted">A PIN locks after 3 wrong tries in a row. Try it: send 3 payments with a wrong PIN.</p>
          </Card>

          <div className="space-y-5">
            <Card>
              <h2 className="text-lg font-bold text-ink">Balances</h2>
              <div className="mt-3"><BalanceChart accounts={accounts.data} /></div>
            </Card>
            <Card aria-live="polite">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-ink">Reconciliation</h2>
                  <p className="text-xs text-muted">Recomputes every balance from the ledger of settled payments. Also runs on a schedule.</p>
                </div>
                <Button variant="secondary" onClick={() => reconcile.mutate()} loading={reconcile.isPending}>
                  <Scale className="size-4" aria-hidden /> Run check
                </Button>
              </div>
              {reconcile.isError && <div className="mt-3"><ErrorNote>{reconcile.error.message}</ErrorNote></div>}
              {reconcile.data && <ReconcileResult r={reconcile.data} />}
            </Card>
          </div>
        </div>
      )}
    </>
  )
}

function ReconcileResult({ r }: { r: ReconcileReport }) {
  const ok = r.mismatches === 0
  return (
    <div className="mt-4">
      <p className={`flex items-center gap-2 text-sm font-semibold ${ok ? 'text-ok-text' : 'text-bad-text'}`}>
        {ok ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
        {ok ? `All ${r.accounts} accounts match the ledger` : `${r.mismatches} of ${r.accounts} accounts do not match the ledger`}
      </p>
      <p className="mt-1 text-xs text-muted">Total {formatINR(r.totalBalance)} · checked {formatDateTime(r.at)}. Money only moves between accounts, so the total never changes.</p>
      <table className="mt-3 w-full text-xs">
        <caption className="sr-only">Balance compared with the ledger, per account</caption>
        <thead className="text-left text-muted"><tr><th className="py-1 font-medium">Account</th><th className="py-1 text-right font-medium">Balance</th><th className="py-1 text-right font-medium">Ledger says</th><th className="py-1"><span className="sr-only">Match</span></th></tr></thead>
        <tbody className="divide-y divide-line tabular-nums">
          {r.details.map((d) => (
            <tr key={d.vpa}>
              <td className="py-1.5 text-ink">{d.vpa}</td>
              <td className="py-1.5 text-right text-ink">{formatINR(d.balance)}</td>
              <td className="py-1.5 text-right text-ink">{formatINR(d.expected)}</td>
              <td className="py-1.5 text-right">{d.ok ? <Check className="ml-auto size-3.5 text-ok-text" aria-label="Matches" /> : <X className="ml-auto size-3.5 text-bad-text" aria-label="Mismatch" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
