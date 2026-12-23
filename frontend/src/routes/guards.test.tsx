import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { useAuth } from '../store/auth'
import { mockFetch, renderAt, signInAs } from '../test/utils'

describe('route guards and navigation', () => {
  afterEach(() => useAuth.getState().signOut())

  it('sends signed-out visitors to the login page', () => {
    renderAt(<App />, '/history')
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('treats an expired session as signed out', () => {
    useAuth.setState({ session: { token: 't', username: 'alice', role: 'USER', vpa: 'alice@demo', expiresAt: Date.now() - 1 } })
    renderAt(<App />, '/history')
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('keeps users out of admin pages', () => {
    signInAs('USER')
    mockFetch({})
    renderAt(<App />, '/admin/accounts')
    expect(screen.queryByRole('heading', { name: 'Accounts' })).not.toBeInTheDocument()
  })

  it('keeps admins out of user pages', async () => {
    signInAs('ADMIN')
    mockFetch({})
    renderAt(<App />, '/history')
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
  })

  it('shows each role its own menu', () => {
    signInAs('ADMIN')
    renderAt(<App />, '/admin')
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!
    expect(nav).toHaveTextContent(/Overview.*Accounts.*Pipeline.*Mesh.*Assistant/)
    expect(nav).not.toHaveTextContent('History')
  })

  it('signs out: revokes the token on the server and returns to login', async () => {
    signInAs('USER')
    const calls = mockFetch({ 'POST /api/auth/logout': [204, undefined] })
    renderAt(<App />, '/history')
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(calls.some((c) => c.url === '/api/auth/logout')).toBe(true)
    expect(useAuth.getState().session).toBeNull()
  })
})
