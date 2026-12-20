import { mockFetch, signInAs } from '../test/utils'
import { useAuth } from '../store/auth'
import { api, ApiError } from './api'

describe('api client', () => {
  afterEach(() => useAuth.getState().signOut())

  it('adds the bearer token and parses JSON', async () => {
    signInAs('USER')
    const calls = mockFetch({ 'GET /api/me': [200, { username: 'alice' }] })
    await expect(api('/api/me')).resolves.toEqual({ username: 'alice' })
    expect((calls[0]!.init!.headers as Record<string, string>).Authorization).toBe('Bearer tok-alice')
  })

  it("uses the server's error code and message", async () => {
    mockFetch({ 'POST /api/auth/login': [401, { error: 'invalid_credentials', message: 'Wrong username or password.' }] })
    const err = await api('/api/auth/login', { method: 'POST', body: {}, anonymous: true }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 401, code: 'invalid_credentials', message: 'Wrong username or password.' })
  })

  it('signs out when an authenticated call gets 401', async () => {
    signInAs('USER')
    mockFetch({ 'GET /api/me': [401, undefined] })
    await expect(api('/api/me')).rejects.toMatchObject({ status: 401, message: expect.stringMatching(/session has ended/i) })
    expect(useAuth.getState().session).toBeNull()
  })

  it('reports an unreachable backend in plain words', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api('/api/me')).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/cannot reach/i) })
  })
})
