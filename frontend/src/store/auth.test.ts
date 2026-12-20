import { loginResponse } from '../test/utils'
import { homeFor, isExpired, useAuth } from './auth'

describe('auth store', () => {
  afterEach(() => useAuth.getState().signOut())

  it('stores the session with an absolute expiry', () => {
    useAuth.getState().signIn(loginResponse(), 1_000)
    const s = useAuth.getState().session!
    expect(s).toMatchObject({ token: 'tok-alice', username: 'alice', role: 'USER', vpa: 'alice@demo' })
    expect(s.expiresAt).toBe(1_000 + 3_600_000)
  })

  it('keeps the session in sessionStorage, not localStorage', () => {
    useAuth.getState().signIn(loginResponse())
    expect(sessionStorage.getItem('upimesh-session')).toContain('tok-alice')
    expect(localStorage.getItem('upimesh-session')).toBeNull()
  })

  it('knows when a session has expired', () => {
    useAuth.getState().signIn(loginResponse(), 0)
    const s = useAuth.getState().session
    expect(isExpired(s, 3_599_999)).toBe(false)
    expect(isExpired(s, 3_600_000)).toBe(true)
    expect(isExpired(null)).toBe(true)
  })

  it('sends each role to its own home page', () => {
    expect(homeFor('USER')).toBe('/')
    expect(homeFor('ADMIN')).toBe('/admin')
  })
})
