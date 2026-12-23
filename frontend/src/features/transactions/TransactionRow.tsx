import { ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatINR, formatTime } from '../../lib/format'
import type { TransactionSummary } from '../../lib/types'

interface Props {
  tx: TransactionSummary
  /** The signed-in user's UPI ID, to tell sent from received. */
  myVpa: string
  names: Map<string, string> | undefined
}

export function TransactionRow({ tx, myVpa, names }: Props) {
  const nameOf = (vpa: string) => names?.get(vpa) ?? vpa
  const neutral = !myVpa
  const sent = tx.senderVpa === myVpa
  const other = sent ? tx.receiverVpa : tx.senderVpa
  const name = neutral ? `${nameOf(tx.senderVpa)} → ${nameOf(tx.receiverVpa)}` : nameOf(other)
  const moved = tx.status === 'SETTLED'
  return (
    <li>
      <Link
        to={`/history/${tx.id}`}
        className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-raised"
        aria-label={neutral
          ? `${name}, ${formatINR(tx.amount)}, ${tx.status.toLowerCase()}`
          : `${sent ? 'Sent' : 'Received'} ${formatINR(tx.amount)} ${sent ? 'to' : 'from'} ${name}, ${tx.status.toLowerCase()}`}
      >
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${sent ? 'bg-raised text-accent' : 'bg-ok/20 text-ok-text'}`}>
          {sent ? <ArrowUpRight className="size-5" aria-hidden /> : <ArrowDownLeft className="size-5" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{name}</span>
          <span className="block truncate text-xs text-muted">
            {neutral ? `#${tx.id}` : sent ? 'Sent' : 'Received'} · {formatTime(tx.receivedAt)}
            {tx.hopCount > 0 && ` · ${tx.hopCount} hop${tx.hopCount === 1 ? '' : 's'}`}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className={`text-sm font-semibold tabular-nums ${!moved ? 'text-muted line-through decoration-1' : sent ? 'text-ink' : 'text-ok-text'}`}>
            {!neutral && (sent ? '−' : '+')}
            {formatINR(tx.amount)}
          </span>
          <StatusBadge status={tx.status} />
        </span>
        <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
      </Link>
    </li>
  )
}
