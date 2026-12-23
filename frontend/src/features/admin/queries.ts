import { queryOptions } from '@tanstack/react-query'
import { api } from '../../lib/api'
import type { Account, ActivityBucket, AdminStats, Pipeline } from '../../lib/types'

/** Admin data. All under ['admin', ...] so a live payment event refreshes them together. */
export const statsQuery = queryOptions({
  queryKey: ['admin', 'stats'],
  queryFn: ({ signal }) => api<AdminStats>('/api/admin/stats', { signal }),
  refetchInterval: 15_000,
})

export function activityQuery(minutes: number) {
  return queryOptions({
    queryKey: ['admin', 'activity', minutes],
    queryFn: ({ signal }) => api<ActivityBucket[]>(`/api/admin/activity?minutes=${minutes}`, { signal }),
    refetchInterval: 30_000,
  })
}

export const accountsQuery = queryOptions({
  queryKey: ['admin', 'accounts'],
  queryFn: ({ signal }) => api<Account[]>('/api/accounts', { signal }),
})

export const pipelineQuery = queryOptions({
  queryKey: ['admin', 'pipeline'],
  queryFn: ({ signal }) => api<Pipeline>('/api/admin/pipeline', { signal }),
  refetchInterval: 2_000,
})

export const duplicateCacheQuery = queryOptions({
  queryKey: ['admin', 'idempotency'],
  queryFn: ({ signal }) => api<{ size: number }>('/api/admin/idempotency', { signal }),
  refetchInterval: 10_000,
})
