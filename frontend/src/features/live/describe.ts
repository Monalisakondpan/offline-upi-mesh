import { formatINR } from '../../lib/format'
import type { PaymentEvent } from '../../lib/types'
import type { Toast } from '../../store/toasts'

/** Turn a payment event into a popup, worded for whoever is looking. */
export function describe(e: PaymentEvent, myVpa: string | null, names: Map<string, string> | undefined): Omit<Toast, 'id'> {
  const name = (vpa: string) => names?.get(vpa) ?? vpa
  const amount = formatINR(e.amount)
  const ok = e.status === 'SETTLED'
  const tone = ok ? 'ok' : 'bad'

  if (myVpa === null) {
    // Admin: every payment in the system.
    return {
      tone,
      title: `#${e.transactionId} ${ok ? 'settled' : e.status.toLowerCase()}`,
      text: `${name(e.senderVpa)} → ${name(e.receiverVpa)}, ${amount}${e.reason ? ` · ${e.reason}` : ''}`,
    }
  }
  const to = `/history/${e.transactionId}`
  if (e.receiverVpa === myVpa && e.senderVpa !== myVpa) {
    return ok
      ? { tone, title: `${name(e.senderVpa)} sent you ${amount}`, text: 'It reached the bank and has settled.', to }
      : { tone, title: `A payment from ${name(e.senderVpa)} did not go through`, text: e.reason ?? undefined, to }
  }
  return ok
    ? { tone, title: `${amount} to ${name(e.receiverVpa)} settled`, text: `Processed in ${e.processingMillis} ms once it reached the bank.`, to }
    : { tone, title: `Your ${amount} to ${name(e.receiverVpa)} was ${e.status.toLowerCase()}`, text: e.reason ?? undefined, to }
}

/** ws://host/ws, or wss:// when the page is on https: same origin as the page. */
export function wsUrl(loc: Pick<Location, 'protocol' | 'host'> = window.location) {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws`
}
