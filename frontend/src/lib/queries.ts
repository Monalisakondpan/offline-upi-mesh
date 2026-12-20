import { queryOptions } from '@tanstack/react-query'
import { api } from './api'
import type { Me } from './types'

/** Query definitions shared across pages, so the same data is fetched and cached once. */
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => api<Me>('/api/me', { signal }),
  staleTime: 15_000,
})
