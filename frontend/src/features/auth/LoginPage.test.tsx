import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { loginResponse, mockFetch, renderAt } from '../../test/utils'

const me = { username: 'alice', role: 'USER', vpa: 'alice@demo', account: { vpa: 'alice@demo', holderName: 'Alice Sharma', balance: 5000, pinLocked: false, pinFailedAttempts: 0 } }

describe('login page', () => {
  afterEach(() => useAuth.getState().signOut())

  it('shows and hides the password with the eye button', async () => {
    renderAt(<App />, '/login')
    const pw = screen.getByLabelText('Password')
    expect(pw).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(pw).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(pw).toHaveAttribute('type', 'password')
  })

  it('shows the server message on wrong credentials', async () => {
    mockFetch({ 'POST /api/auth/login': [401, { error: 'invalid_credentials', message: 'Wrong username or password.' }] })
    renderAt(<App />, '/login')
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'nope')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.')
    expect(useAuth.getState().session).toBeNull()
  })

  it('signs a user in with a demo account and lands on Home with the balance', async () => {
    const calls = mockFetch({ 'POST /api/auth/login': [200, loginResponse('USER')], 'GET /api/me': [200, me] })
    renderAt(<App />, '/login')
    await userEvent.click(screen.getByRole('button', { name: /alice/i }))
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByTestId('balance')).toHaveTextContent('₹5,000.00')
    expect(JSON.parse(calls[0]!.init!.body as string)).toEqual({ username: 'alice', password: 'demo1234' })
  })

  it('sends an admin to the operator console', async () => {
    mockFetch({ 'POST /api/auth/login': [200, loginResponse('ADMIN')] })
    renderAt(<App />, '/login')
    await userEvent.click(screen.getByRole('button', { name: /admin/i }))
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /accounts/i }).length).toBeGreaterThan(0)
  })
})
