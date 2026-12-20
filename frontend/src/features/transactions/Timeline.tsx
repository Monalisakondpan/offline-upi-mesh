import { Check, Circle, Lock, Radio, X } from 'lucide-react'
import { formatDateTime, formatDuration } from '../../lib/format'
import type { Transaction } from '../../lib/types'

interface Step {
  title: string
  text: string
  at?: string
  /** Time since the previous step. */
  after?: string
  tone: 'done' | 'bad' | 'next'
  icon: typeof Check
}

/** The payment's life as a vertical timeline, built from its audit history. */
function steps(tx: Transaction, senderName: string): Step[] {
  const hops = `${tx.hopCount} hop${tx.hopCount === 1 ? '' : 's'}`
  const out: Step[] = [
    { title: 'Signed and encrypted', text: `On ${senderName}'s phone, protected with the UPI PIN.`, at: tx.signedAt, tone: 'done', icon: Lock },
  ]
  let prev = tx.signedAt
  for (const e of tx.history) {
    const after = formatDuration(prev, e.at)
    prev = e.at
    switch (e.to) {
      case 'RECEIVED':
        out.push({ title: 'Reached the bank', text: `Carried across the mesh in ${hops}, then uploaded by ${tx.bridgeNodeId ?? 'a phone with internet'}.`, at: e.at, after, tone: 'done', icon: Radio })
        break
      case 'DECRYPTED':
        out.push({ title: 'Opened and verified', text: 'The bank decrypted the packet and checked it was not tampered with or replayed.', at: e.at, after, tone: 'done', icon: Check })
        break
      case 'SETTLED':
        out.push({ title: 'Settled', text: 'Money moved from sender to receiver.', at: e.at, after, tone: 'done', icon: Check })
        break
      case 'REJECTED':
        out.push({ title: 'Rejected', text: e.reason ?? 'A bank rule refused it.', at: e.at, after, tone: 'bad', icon: X })
        break
      case 'FAILED':
        out.push({ title: 'Failed', text: e.reason ?? 'The packet could not be used.', at: e.at, after, tone: 'bad', icon: X })
        break
    }
  }
  const last = tx.history.at(-1)?.to
  if (last === 'RECEIVED') out.push({ title: 'Opening and verifying', text: 'Waiting for a settlement worker.', tone: 'next', icon: Circle })
  if (last === 'RECEIVED' || last === 'DECRYPTED') out.push({ title: 'Settlement', text: 'Money moves once checks pass.', tone: 'next', icon: Circle })
  return out
}

const DOT = {
  done: 'bg-accent text-on-accent',
  bad: 'bg-bad text-[#16131f]',
  next: 'border border-dashed border-subtle text-subtle',
}

export function Timeline({ tx, senderName }: { tx: Transaction; senderName: string }) {
  const list = steps(tx, senderName)
  return (
    <ol className="mt-5">
      {list.map((s, i) => (
        <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0">
          {i < list.length - 1 && <span aria-hidden className="absolute top-9 bottom-1 left-[1.05rem] w-px bg-line" />}
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${DOT[s.tone]}`}>
            <s.icon className="size-4" aria-hidden strokeWidth={2.5} />
          </span>
          <div className="min-w-0 pt-1">
            <p className={`text-sm font-semibold ${s.tone === 'next' ? 'text-muted' : 'text-ink'}`}>
              {s.title}
              {s.tone === 'next' && <span className="sr-only"> (not yet)</span>}
            </p>
            <p className="mt-0.5 text-sm text-muted">{s.text}</p>
            {s.at && (
              <p className="mt-1 text-xs text-muted">
                {formatDateTime(s.at)}
                {s.after && ` · ${s.after} later`}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
