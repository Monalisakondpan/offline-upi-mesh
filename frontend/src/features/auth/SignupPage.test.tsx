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
  })

  async function fillValid(name = ' Priya Sharma ') {
    await userEvent.type(screen.getByLabelText('Full name'), name)
    await userEvent.type(screen.getByLabelText('Username'), good.username)
    await userEvent.type(screen.getByLabelText('Password'), good.password)
    await userEvent.type(screen.getByLabelText('UPI PIN'), good.pin)
  }

  it('creates the account, signs the user in and lands on Home', async () => {
    const created = { accessToken: 'tok-priya', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'priya', role: 'USER', vpa: 'priya@demo' }
    const me = { username: 'priya', role: 'USER', vpa: 'priya@demo', account: { vpa: 'priya@demo', holderName: 'Priya Sharma', balance: 5000, pinLocked: false, pinFailedAttempts: 0 } }
    const calls = mockFetch({ 'POST /api/auth/register': [201, created], 'GET /api/me': [200, me] })
    renderAt(<App />, '/signup')
    await userEvent.type(screen.getByLabelText('Username'), good.username)
    expect(screen.getByText('Your UPI ID will be priya@demo')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Password'), good.password)
    expect(screen.getByText('Strength: fair')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Full name'), ' Priya Sharma ')
    await userEvent.type(screen.getByLabelText('UPI PIN'), good.pin)
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByTestId('balance')).toHaveTextContent('₹5,000.00')
    expect(useAuth.getState().session?.vpa).toBe('priya@demo')
    const sent = calls.find((c) => c.url === '/api/auth/register')!
    expect(JSON.parse(sent.init!.body as string)).toEqual({ ...good, fullName: 'Priya Sharma' })
    expect(new Headers(sent.init!.headers).get('Authorization')).toBeNull()
  })

  it('a taken username is shown under the username field', async () => {
    mockFetch({ 'POST /api/auth/register': [409, { error: 'username_taken', message: 'That username is taken. Try another.' }] })
    renderAt(<App />, '/signup')
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByText('That username is taken. Try another.')).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).toBeNull()
    // Editing the username clears the server's message.
    await userEvent.type(screen.getByLabelText('Username'), '2')
    expect(screen.queryByText('That username is taken. Try another.')).toBeNull()
  })

  it('other server errors are shown above the button', async () => {
    mockFetch({ 'POST /api/auth/register': [403, { error: 'signup_closed', message: 'Sign-up is closed on this server. Use a demo account.' }] })
    renderAt(<App />, '/signup')
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-up is closed on this server.')
    expect(useAuth.getState().session).toBeNull()
  })

  it('an invalid form sends nothing', async () => {
    const calls = mockFetch({})
    renderAt(<App />, '/signup')
    await userEvent.type(screen.getByLabelText('Username'), 'ab')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText('Use 3 to 20 lowercase letters or digits.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('sends a signed-in user home', async () => {
    useAuth.getState().signIn(loginResponse('ADMIN'))
    mockFetch({})
    renderAt(<App />, '/signup')
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
  })
})
