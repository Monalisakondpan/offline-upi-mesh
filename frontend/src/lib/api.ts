import { useAuth } from '../store/auth'

/** An error from the API, with the server's machine-readable code when it sent one. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const FRIENDLY: Record<number, string> = {
  0: 'Cannot reach the bank. Is the backend running?',
  401: 'Your session has ended. Please sign in again.',
  403: 'You are not allowed to do that.',
  404: 'Not found.',
  429: 'Too many requests. Wait a moment and try again.',
  502: 'The bank is starting up or unavailable. Try again shortly.',
  503: 'The service is temporarily unavailable.',
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  /** Do not sign the user out on 401 (the login call itself). */
  anonymous?: boolean
}

/**
 * Every API call goes through here: adds the bearer token, sends and parses JSON,
 * and turns failures into ApiError with a message a person can read. A 401 on an
 * authenticated call means the token expired or was revoked: sign out.
 */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const session = useAuth.getState().session
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (session && !opts.anonymous) headers.Authorization = `Bearer ${session.token}`

  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, 'network_error', FRIENDLY[0]!)
  }

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !opts.anonymous) useAuth.getState().signOut()
    const body = (data ?? {}) as { error?: string; message?: string }
    throw new ApiError(
      res.status,
      body.error ?? `http_${res.status}`,
      body.message ?? FRIENDLY[res.status] ?? `Request failed (${res.status}).`,
    )
  }
  return data as T
}

/**
 * Downloads a file from the API (with the bearer token, which a plain link
 * cannot send) and hands it to the browser as a download.
 */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const session = useAuth.getState().session
  let res: Response
  try {
    res = await fetch(path, { headers: session ? { Authorization: `Bearer ${session.token}` } : {} })
  } catch {
    throw new ApiError(0, 'network_error', FRIENDLY[0]!)
  }
  if (!res.ok) {
    if (res.status === 401) useAuth.getState().signOut()
    throw new ApiError(res.status, `http_${res.status}`, FRIENDLY[res.status] ?? `Download failed (${res.status}).`)
  }
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Give the browser a moment to start the download before freeing the file.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
