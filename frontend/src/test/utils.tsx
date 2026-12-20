import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { makeQueryClient } from '../lib/queryClient'
import type { LoginResponse, Role } from '../lib/types'
import { useAuth } from '../store/auth'

export function renderAt(ui: ReactElement, path = '/') {
  const client = makeQueryClient()
  client.setDefaultOptions({ queries: { retry: false } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

export function loginResponse(role: Role = 'USER'): LoginResponse {
  return role === 'ADMIN'
    ? { accessToken: 'tok-admin', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'admin', role, vpa: null }
    : { accessToken: 'tok-alice', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'alice', role, vpa: 'alice@demo' }
}

export function signInAs(role: Role = 'USER') {
  useAuth.getState().signIn(loginResponse(role))
}

/** Replace fetch with a router of path -> [status, body]. Records each call. */
export function mockFetch(routes: Record<string, [number, unknown]>) {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const method = init?.method ?? 'GET'
    // Exact URL first, then the path without its query string.
    const hit = routes[`${method} ${url}`] ?? routes[`${method} ${url.split('?')[0]}`]
    if (!hit) return new Response(JSON.stringify({ error: 'not_found', message: 'Not found.' }), { status: 404 })
    return new Response(hit[1] === undefined ? '' : JSON.stringify(hit[1]), { status: hit[0] })
  }))
  return calls
}
