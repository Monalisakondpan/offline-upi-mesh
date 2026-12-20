import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

/** Retry network blips and 5xx once; never retry a 4xx (it will fail the same way). */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (count, err) => count < 1 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  })
}

export const queryClient = makeQueryClient()
