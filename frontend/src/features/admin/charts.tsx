import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatINR, formatTime } from '../../lib/format'
import type { Account, ActivityBucket } from '../../lib/types'
import { OUTCOMES } from './outcomes'

/*
 * Chart conventions (from the dataviz method): thin bars with 4px rounded ends,
 * recessive grid and axes in text tokens, a legend for 2+ series with icon and
 * label (never colour alone), a tooltip on every chart, and a table view.
 * Series colours are CSS variables validated per theme in index.css.
 */
const AXIS = { fontSize: 12, fill: 'var(--muted)' }

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-muted" aria-label="Legend">
      {OUTCOMES.map((o) => (
        <li key={o.key} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: o.color }} />
          <o.icon className="size-3.5" aria-hidden />
          {o.label}
        </li>
      ))}
    </ul>
  )
}

function TipCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg shadow-black/20">
      <p className="mb-1 font-semibold text-ink">{title}</p>
      {children}
    </div>
  )
}

interface TipProps<T> {
  active?: boolean
  payload?: { payload: T }[]
}

function ActivityTip({ active, payload }: TipProps<ActivityBucket>) {
  const b = payload?.[0]?.payload
  if (!active || !b) return null
  const total = b.settled + b.failed + b.rejected
  return (
    <TipCard title={formatTime(b.minute)}>
      {OUTCOMES.map((o) => (
        <p key={o.key} className="flex items-center justify-between gap-6 text-muted">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-sm" style={{ background: o.color }} />
            {o.label}
          </span>
          <span className="text-ink tabular-nums">{b[o.key]}</span>
        </p>
      ))}
      <p className="mt-1 flex justify-between gap-6 border-t border-line pt-1 text-muted">
        Total <span className="text-ink tabular-nums">{total}</span>
      </p>
      {b.settledAmount > 0 && <p className="text-muted">{formatINR(b.settledAmount)} settled</p>}
    </TipCard>
  )
}

/** Finished payments per minute, stacked by outcome, with a table view. */
export function ActivityChart({ data }: { data: ActivityBucket[] }) {
  const [table, setTable] = useState(false)
  const total = data.reduce((n, b) => n + b.settled + b.failed + b.rejected, 0)
  const busy = data.filter((b) => b.settled + b.failed + b.rejected > 0)
  const tickEvery = Math.max(1, Math.round(data.length / 6))

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Legend />
        <button type="button" onClick={() => setTable((t) => !t)} className="text-xs font-semibold text-accent hover:underline" aria-pressed={table}>
          {table ? 'Show as chart' : 'Show as table'}
        </button>
      </div>
      {table ? (
        busy.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No finished payments in this period.</p>
        ) : (
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Finished payments per minute</caption>
              <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                <tr><th className="py-2 font-medium">Minute</th>{OUTCOMES.map((o) => <th key={o.key} className="py-2 text-right font-medium">{o.label}</th>)}<th className="py-2 text-right font-medium">Settled amount</th></tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {busy.map((b) => (
                  <tr key={b.minute}>
                    <td className="py-1.5 text-ink">{formatTime(b.minute)}</td>
                    {OUTCOMES.map((o) => <td key={o.key} className="py-1.5 text-right text-ink">{b[o.key]}</td>)}
                    <td className="py-1.5 text-right text-ink">{formatINR(b.settledAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="relative h-64" role="img" aria-label={`Bar chart: ${total} finished payments in the last ${data.length} minutes. Use "Show as table" for the numbers.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="minute" tickFormatter={(m: string) => formatTime(m)} interval={tickEvery - 1} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--border)' }} />
              <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={44} />
              <Tooltip content={<ActivityTip />} cursor={{ fill: 'var(--raised)', opacity: 0.6 }} isAnimationActive={false} />
              {OUTCOMES.map((o, i) => (
                <Bar key={o.key} dataKey={o.key} name={o.label} stackId="outcome" fill={o.color} stroke="var(--surface)" strokeWidth={1}
                  radius={i === OUTCOMES.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} maxBarSize={18} />
              ))}
            </BarChart>
          </ResponsiveContainer>
          {total === 0 && (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">
              No finished payments in this period. Send one to see it appear.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function BalanceTip({ active, payload }: TipProps<Account>) {
  const a = payload?.[0]?.payload
  if (!active || !a) return null
  return <TipCard title={a.holderName}><p className="text-muted">{a.vpa}</p><p className="text-ink tabular-nums">{formatINR(a.balance)}</p></TipCard>
}

/** One series (balance per account): one colour, direct labels, no legend. */
export function BalanceChart({ accounts }: { accounts: Account[] }) {
  return (
    <div className="h-52" role="img" aria-label={`Balances: ${accounts.map((a) => `${a.holderName} ${formatINR(a.balance)}`).join(', ')}.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={accounts} layout="vertical" margin={{ top: 0, right: 84, bottom: 0, left: 0 }} barCategoryGap="30%">
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="holderName" tick={{ ...AXIS, fill: 'var(--text)' }} tickLine={false} axisLine={false} width={64} />
          <Tooltip content={<BalanceTip />} cursor={{ fill: 'var(--raised)', opacity: 0.6 }} isAnimationActive={false} />
          <Bar dataKey="balance" fill="var(--accent)" radius={[0, 4, 4, 0]} isAnimationActive={false} maxBarSize={22}>
            <LabelList dataKey="balance" position="right" formatter={(v) => formatINR(Number(v))} style={{ fontSize: 12, fill: 'var(--text)' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface QueueSample {
  at: string
  messages: number
}

function QueueTip({ active, payload }: TipProps<QueueSample>) {
  const s = payload?.[0]?.payload
  if (!active || !s) return null
  return <TipCard title={new Date(s.at).toLocaleTimeString()}><p className="text-muted">Waiting in queue: <span className="text-ink tabular-nums">{s.messages}</span></p></TipCard>
}

/** Settlement queue depth over time, one series. */
export function QueueChart({ samples }: { samples: QueueSample[] }) {
  return (
    <div className="h-48" role="img" aria-label={`Line chart of payments waiting in the settlement queue. Latest: ${samples.at(-1)?.messages ?? 0}.`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={samples} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="at" tickFormatter={(t: string) => new Date(t).toLocaleTimeString([], { minute: '2-digit', second: '2-digit' })} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={40} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={44} />
          <Tooltip content={<QueueTip />} isAnimationActive={false} />
          <Area type="monotone" dataKey="messages" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.15} isAnimationActive={false} dot={false} activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
