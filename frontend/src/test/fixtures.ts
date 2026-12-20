import type { Transaction, TransactionPage, TransactionSummary } from '../lib/types'

const T0 = '2026-12-19T10:00:00Z'

export function summary(over: Partial<TransactionSummary> = {}): TransactionSummary {
  return {
    id: 101, status: 'SETTLED', failureReason: null, senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 250,
    signedAt: T0, receivedAt: '2026-12-19T10:03:05Z', completedAt: '2026-12-19T10:03:06Z', hopCount: 3, ...over,
  }
}

export function detail(over: Partial<Transaction> = {}): Transaction {
  return {
    ...summary(),
    packetHash: 'ab12cd34ef56'.repeat(5) + 'abcd',
    bridgeNodeId: 'phone-bridge',
    history: [
      { from: null, to: 'RECEIVED', reason: null, at: '2026-12-19T10:03:05Z' },
      { from: 'RECEIVED', to: 'DECRYPTED', reason: null, at: '2026-12-19T10:03:05.400Z' },
      { from: 'DECRYPTED', to: 'SETTLED', reason: null, at: '2026-12-19T10:03:06Z' },
    ],
    ...over,
  }
}

export function page(items: TransactionSummary[], over: Partial<TransactionPage> = {}): TransactionPage {
  return { items, page: 0, size: 15, totalItems: items.length, totalPages: 1, ...over }
}

export const directory = [
  { vpa: 'alice@demo', holderName: 'Alice' },
  { vpa: 'bob@demo', holderName: 'Bob' },
  { vpa: 'carol@demo', holderName: 'Carol' },
]
