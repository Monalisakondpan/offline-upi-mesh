import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { loginResponse, mockFetch, renderAt } from '../../test/utils'
import { strength, validate } from './signupRules'

const good = { fullName: 'Priya Sharma', username: 'priya', password: 'secret123', pin: '4321' }

describe('sign-up checks', () => {
  it('accepts a valid form', () => expect(validate(good)).toEqual({}))

  it('flags each bad field', () => {
    expect(Object.keys(validate({ fullName: ' ', username: 'Priya!', password: 'short', pin: '12a4' })).sort()).toEqual(
      ['fullName', 'password', 'pin', 'username'],
    )
    expect(validate({ ...good, password: 'onlyletters' }).password).toBeDefined()
    expect(validate({ ...good, password: '12345678' }).password).toBeDefined()
    expect(validate({ ...good, username: 'ab' }).username).toBeDefined()
  })

  it('rates password strength', () => {
    expect(strength('')).toBeNull()
    expect(strength('abc')).toBe('weak')
    expect(strength('secret123')).toBe('fair')
    expect(strength('Secret-12345')).toBe('strong')
  })
})

describe('create account page', () => {
  afterEach(() => useAuth.getState().signOut())

  it('is reached from the login page', async () => {
    renderAt(<App />, '/login')
    await userEvent.click(screen.getByRole('link', { name: 'Create an account' }))
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
  })

  it('shows errors only after a submit attempt', async () => {
    renderAt(<App />, '/signup')
    expect(screen.queryByText(/2 to 60 characters/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByLabelText('Full name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText(/2 to 60 characters/)).toBeInTheDocument()
    expect(screen.getByText('The UPI PIN is exactly 4 digits.')).toBeInTheDocument()
    expect(screen.queryByText(/sign-up is turned off/i)).toBeNull()
  })

  it('a valid form sends nothing and explains the demo', async () => {
    const calls = mockFetch({})
    renderAt(<App />, '/signup')
    await userEvent.type(screen.getByLabelText('Full name'), good.fullName)
    await userEvent.type(screen.getByLabelText('Username'), good.username)
    expect(screen.getByText('Your UPI ID will be priya@demo')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Password'), good.password)
    expect(screen.getByText('Strength: fair')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('UPI PIN'), good.pin)
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByRole('status')).toHaveTextContent(/sign-up is turned off in this demo/i)
    expect(calls).toHaveLength(0)
  })

  it('a demo account button fills the sign-in form', async () => {
    const calls = mockFetch({ 'POST /api/auth/login': [200, loginResponse('ADMIN')] })
    renderAt(<App />, '/signup')
    await userEvent.type(screen.getByLabelText('Full name'), good.fullName)
    await userEvent.type(screen.getByLabelText('Username'), good.username)
    await userEvent.type(screen.getByLabelText('Password'), good.password)
    await userEvent.type(screen.getByLabelText('UPI PIN'), good.pin)
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    await userEvent.click(screen.getByRole('button', { name: /sign in as bob/i }))
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveValue('bob')
    expect(screen.getByLabelText('Password')).toHaveValue('demo1234')
    expect(calls).toHaveLength(0)
  })

  it('sends a signed-in user home', async () => {
    useAuth.getState().signIn(loginResponse('ADMIN'))
    mockFetch({})
    renderAt(<App />, '/signup')
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
  })
})
