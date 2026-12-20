import { Check, Clock, X, type LucideIcon } from 'lucide-react'
import type { TxStatus } from '../../lib/types'

const LOOK: Record<TxStatus, { label: string; icon: LucideIcon; className: string }> = {
  SETTLED: { label: 'Settled', icon: Check, className: 'bg-ok' },
  REJECTED: { label: 'Rejected', icon: X, className: 'bg-bad' },
  FAILED: { label: 'Failed', icon: X, className: 'bg-bad' },
  RECEIVED: { label: 'Processing', icon: Clock, className: 'bg-warn' },
  DECRYPTED: { label: 'Processing', icon: Clock, className: 'bg-warn' },
}

/** Colour plus icon plus word, so the status reads without relying on colour. Dark text on the pastel: 8.6:1 or better. */
export function StatusBadge({ status }: { status: TxStatus }) {
  const { label, icon: Icon, className } = LOOK[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#16131f] ${className}`}>
      <Icon className="size-3.5" aria-hidden strokeWidth={2.5} />
      {label}
    </span>
  )
}
