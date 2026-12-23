import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from './api'
import type { Contact, Me, Transaction, TransactionPage } from './types'

/** Query definitions shared across pages, so the same data is fetched and cached once. */
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => api<Me>('/api/me', { signal }),
  staleTime: 15_000,
})

/** Everyone you can pay. Changes rarely, so it is cached for 5 minutes. */
export const contactsQuery = queryOptions({
  queryKey: ['directory'],
  queryFn: ({ signal }) => api<Contact[]>('/api/directory', { signal }),
  staleTime: 5 * 60_000,
})

/** The same data (same cache entry) as UPI ID -> name. */
export const directoryQuery = queryOptions({
  ...contactsQuery,
  select: (list: Contact[]) => new Map(list.map((c) => [c.vpa, c.holderName])),
})

export type Direction = 'ALL' | 'SENT' | 'RECEIVED'
export type StatusFilter = 'ALL' | 'SETTLED' | 'PENDING' | 'REJECTED' | 'FAILED'

export interface SearchParams {
  q: string
  direction: Direction
  status: StatusFilter
  page: number
  size: number
}

const STATUS_PARAM: Record<StatusFilter, string> = {
  ALL: '',
  SETTLED: 'SETTLED',
  PENDING: 'RECEIVED,DECRYPTED',
  REJECTED: 'REJECTED',
  FAILED: 'FAILED',
}

export function searchUrl(p: SearchParams): string {
  const qs = new URLSearchParams({ page: String(p.page), size: String(p.size) })
  if (p.q.trim()) qs.set('q', p.q.trim())
  if (p.direction !== 'ALL') qs.set('direction', p.direction)
  if (STATUS_PARAM[p.status]) qs.set('status', STATUS_PARAM[p.status])
  return `/api/transactions/search?${qs}`
}

/** One page of search results. The previous page stays on screen while the next loads. */
export function searchQuery(p: SearchParams) {
  return queryOptions({
    queryKey: ['transactions', 'search', p],
    queryFn: ({ signal }) => api<TransactionPage>(searchUrl(p), { signal }),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
}

/** One payment. Polls every 2 s while it is still being processed, then stops. */
export function transactionQuery(id: string) {
  return queryOptions({
    queryKey: ['transactions', 'one', id],
    queryFn: ({ signal }) => api<Transaction>(`/api/transactions/${encodeURIComponent(id)}`, { signal }),
    refetchInterval: (q) => (q.state.data && !isFinal(q.state.data.status) ? 2000 : false),
  })
}

export function isFinal(s: string) {
  return s === 'SETTLED' || s === 'REJECTED' || s === 'FAILED'
}
