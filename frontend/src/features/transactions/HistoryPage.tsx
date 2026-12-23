import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ReceiptText, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Card } from '../../components/ui/Card'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { dayLabel } from '../../lib/format'
import { directoryQuery, searchQuery, type Direction, type StatusFilter } from '../../lib/queries'
import type { TransactionSummary } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { TransactionRow } from './TransactionRow'

const PAGE_SIZE = 15
const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'SENT', label: 'Sent' },
  { value: 'RECEIVED', label: 'Received' },
]
const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Any status' },
  { value: 'SETTLED', label: 'Settled' },
  { value: 'PENDING', label: 'Processing' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'FAILED', label: 'Failed' },
]

function oneOf<T extends string>(value: string | null, allowed: { value: T }[], fallback: T): T {
  return allowed.some((a) => a.value === value) ? (value as T) : fallback
}

/** Group consecutive rows under "Today", "Yesterday", or a date. */
function byDay(items: TransactionSummary[]) {
  const groups: { label: string; items: TransactionSummary[] }[] = []
  for (const tx of items) {
    const label = dayLabel(tx.receivedAt)
    const last = groups.at(-1)
    if (last?.label === label) last.items.push(tx)
    else groups.push({ label, items: [tx] })
  }
  return groups
}

/**
 * Every payment, with search and filters. The filters live in the address bar
 * (?q=bob&status=SETTLED&page=2), so a filtered view can be bookmarked or shared,
 * and Back undoes a filter change.
 */
export function HistoryPage() {
  const myVpa = useAuth((s) => s.session?.vpa) ?? ''
  const admin = useAuth((s) => s.session?.role) === 'ADMIN'
  const [params, setParams] = useSearchParams()
  const direction = oneOf(params.get('direction'), DIRECTIONS, 'ALL')
  const status = oneOf(params.get('status'), STATUSES, 'ALL')
  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0)

  const [text, setText] = useState(params.get('q') ?? '')
  const typing = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(typing.current), [])

  function update(changes: Record<string, string>) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (!v || v === 'ALL' || (k === 'page' && v === '0')) next.delete(k)
        else next.set(k, v)
      }
      if (!('page' in changes)) next.delete('page')
      return next
    }, { replace: 'q' in changes })
  }

  /** Search as you type, but only once typing pauses for 300 ms: one request, not one per key. */
  function onType(value: string) {
    setText(value)
    window.clearTimeout(typing.current)
    typing.current = window.setTimeout(() => update({ q: value.trim() }), 300)
  }

  const results = useQuery(searchQuery({ q: params.get('q') ?? '', direction, status, page, size: PAGE_SIZE }))
  const names = useQuery(directoryQuery).data
  const data = results.data
  const first = data && data.totalItems > 0 ? data.page * data.size + 1 : 0
  const last = data ? data.page * data.size + data.items.length : 0

  return (
    <>
      <PageHeader
        title={admin ? 'All payments' : 'History'}
        subtitle={admin ? 'Every payment in the system, newest first.' : 'Every payment you sent or received, newest first.'}
      />

      <Card className="mb-5 space-y-4">
        <label className="relative block">
          <span className="sr-only">Search by name, UPI ID or transaction number</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => onType(e.target.value)}
            placeholder="Search by UPI ID or transaction number"
            maxLength={100}
            className="w-full rounded-xl border border-line bg-bg py-2.5 pr-3.5 pl-10 text-sm text-ink placeholder:text-subtle focus:border-accent focus:outline-none"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          {!admin && <div role="radiogroup" aria-label="Direction" className="inline-flex rounded-xl border border-line bg-bg p-1">
            {DIRECTIONS.map((d) => (
              <button
                key={d.value}
                type="button"
                role="radio"
                aria-checked={direction === d.value}
                onClick={() => update({ direction: d.value })}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  direction === d.value ? 'bg-accent text-on-accent' : 'text-muted hover:text-ink'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>}
          <div role="radiogroup" aria-label="Status" className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={status === s.value}
                onClick={() => update({ status: s.value })}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  status === s.value ? 'border-accent bg-raised text-ink' : 'border-line text-muted hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {results.isPending ? (
        <Spinner label="Loading payments" />
      ) : results.isError ? (
        <ErrorNote>{results.error.message}</ErrorNote>
      ) : data!.items.length === 0 ? (
        <Card className="flex flex-col items-center py-12 text-center">
          <ReceiptText className="size-10 text-subtle" aria-hidden />
          <p className="mt-3 font-semibold text-ink">No payments match</p>
          <p className="mt-1 text-sm text-muted">Try another search or clear the filters.</p>
          {(params.toString() || text) && (
            <button type="button" onClick={() => { window.clearTimeout(typing.current); setText(''); setParams({}) }} className="mt-4 text-sm font-semibold text-accent hover:underline">
              Clear filters
            </button>
          )}
        </Card>
      ) : (
        <Card className={`p-2 transition-opacity sm:p-3 ${results.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={results.isFetching}>
          {byDay(data!.items).map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="px-3 pt-3 pb-1 font-sans text-xs font-semibold tracking-wide text-muted uppercase">{g.label}</h2>
              <ul>
                {g.items.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} myVpa={myVpa} names={names} />
                ))}
              </ul>
            </section>
          ))}
          <nav aria-label="Pages" className="mt-2 flex items-center justify-between border-t border-line px-3 pt-3 pb-1">
            <p className="text-xs text-muted" aria-live="polite">
              Showing {first}–{last} of {data!.totalItems}
            </p>
            <div className="flex gap-2">
              <PagerButton disabled={page === 0} onClick={() => update({ page: String(page - 1) })} label="Previous page">
                <ChevronLeft className="size-4" aria-hidden />
              </PagerButton>
              <PagerButton disabled={page + 1 >= data!.totalPages} onClick={() => update({ page: String(page + 1) })} label="Next page">
                <ChevronRight className="size-4" aria-hidden />
              </PagerButton>
            </div>
          </nav>
        </Card>
      )}
    </>
  )
}

function PagerButton({ disabled, onClick, label, children }: { disabled: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="flex size-9 items-center justify-center rounded-lg border border-line text-ink hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  )
}
