import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CircleCheck, Clock, IndianRupee, ReceiptText, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { formatINR, formatTime } from '../../lib/format'
import { directoryQuery, searchQuery } from '../../lib/queries'
import { ActivityChart } from './charts'
import { accountsQuery, activityQuery, statsQuery } from './queries'
import { StatTile } from './StatTile'

const RANGES = [30, 60, 180]
const number = new Intl.NumberFormat('en-IN')

export function OverviewPage() {
  const [minutes, setMinutes] = useState(60)
  const stats = useQuery(statsQuery)
  const activity = useQuery(activityQuery(minutes))
  const accounts = useQuery(accountsQuery)
  const recent = useQuery(searchQuery({ q: '', direction: 'ALL', status: 'ALL', page: 0, size: 8 }))
  const names = useQuery(directoryQuery).data
  const name = (vpa: string) => names?.get(vpa) ?? vpa

  const s = stats.data
  const refused = s ? s.byStatus.REJECTED + s.byStatus.FAILED : 0
  const finished = s ? s.byStatus.SETTLED + refused : 0
  const rate = finished ? (s!.byStatus.SETTLED / finished) * 100 : 0
  const money = accounts.data?.reduce((sum, a) => sum + a.balance, 0)

  return (
    <>
      <PageHeader title="Overview" subtitle="Every payment in the system. Updates live as payments settle." />
      {stats.isError && <div className="mb-5"><ErrorNote>{stats.error.message}</ErrorNote></div>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={ReceiptText} label="Payments" value={s ? number.format(s.total) : '—'} note="all time" />
        <StatTile icon={CircleCheck} label="Settled" value={s ? `${rate.toFixed(1)}%` : '—'} note={s && `${number.format(s.byStatus.SETTLED)} of ${number.format(finished)} finished`} />
        <StatTile icon={ShieldAlert} label="Refused" value={s ? number.format(refused) : '—'} note={s && `${s.byStatus.REJECTED} rejected · ${s.byStatus.FAILED} failed`} />
        <StatTile icon={money !== undefined ? IndianRupee : Clock} label="Money in the system" value={money !== undefined ? formatINR(money).replace(/\.00$/, '') : '—'} note={s && `${s.inFlight} payment${s.inFlight === 1 ? '' : 's'} in flight`} />
      </div>

      <Card className="mt-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Activity</h2>
            <p className="text-xs text-muted">Finished payments per minute, by outcome</p>
          </div>
          <div role="radiogroup" aria-label="Time range" className="inline-flex rounded-xl border border-line bg-bg p-1">
            {RANGES.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={minutes === r} onClick={() => setMinutes(r)}
                className={`rounded-lg px-3 py-1 text-xs font-medium ${minutes === r ? 'bg-accent text-on-accent' : 'text-muted hover:text-ink'}`}>
                {r < 60 ? `${r} min` : `${r / 60} h`}
              </button>
            ))}
          </div>
        </div>
        {activity.isPending ? <Spinner label="Loading activity" /> : activity.isError ? <ErrorNote>{activity.error.message}</ErrorNote> : <ActivityChart data={activity.data} />}
      </Card>

      <Card className="mt-5 p-2 sm:p-3">
        <div className="flex items-center justify-between px-3 pt-2 pb-2">
          <h2 className="text-lg font-bold text-ink">Latest payments</h2>
          <Link to="/admin/payments" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
            All payments <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        {recent.isPending ? <div className="p-3"><Spinner /></div> : recent.isError ? <div className="p-3"><ErrorNote>{recent.error.message}</ErrorNote></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Latest payments</caption>
              <thead className="text-left text-xs text-muted">
                <tr><th className="px-3 py-2 font-medium">#</th><th className="px-3 py-2 font-medium">From → to</th><th className="px-3 py-2 text-right font-medium">Amount</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Time</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recent.data.items.map((t) => (
                  <tr key={t.id} className="hover:bg-raised/50">
                    <td className="px-3 py-2"><Link to={`/history/${t.id}`} className="font-semibold text-accent hover:underline">{t.id}</Link></td>
                    <td className="px-3 py-2 text-ink">{name(t.senderVpa)} → {name(t.receiverVpa)}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums">{formatINR(t.amount)}</td>
                    <td className="px-3 py-2"><StatusBadge status={t.status} /></td>
                    <td className="px-3 py-2 text-right text-muted">{formatTime(t.receivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
