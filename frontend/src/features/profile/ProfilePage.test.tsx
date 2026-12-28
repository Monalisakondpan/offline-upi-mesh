import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { useToasts } from '../../store/toasts'
import { directory } from '../../test/fixtures'
import { mockFetch, renderAt } from '../../test/utils'

const account = { vpa: 'priya@demo', holderName: 'Priya Sharma', balance: 5000, pinLocked: false, pinFailedAttempts: 0 }
const me = { username: 'priya', role: 'USER', vpa: 'priya@demo', account }
const profile = { username: 'priya', role: 'USER', vpa: 'priya@demo', holderName: 'Priya Sharma', memberSince: '2026-12-20T09:30:00Z', canChangeCredentials: true }
const fresh = { accessToken: 'tok-new', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'priya', role: 'USER', vpa: 'priya@demo' }

function signInAsPriya() {
  useAuth.getState().signIn({ accessToken: 'tok-old', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'priya', role: 'USER', vpa: 'priya@demo' })
}

function routes(over: Record<string, [number, unknown]> = {}) {
  return mockFetch({
    'GET /api/me': [200, me],
    'GET /api/directory': [200, directory],
    'GET /api/me/profile': [200, profile],
    ...over,
  })
}

const body = (calls: { url: string; init?: RequestInit }[], url: string) =>
  JSON.parse(String(calls.find((c) => c.url === url && c.init?.method === 'POST')?.init?.body))

async function fillPassword(current: string, next: string, confirm = next) {
  await userEvent.type(await screen.findByLabelText('Current password'), current)
  await userEvent.type(screen.getByLabelText('New password'), next)
  await userEvent.type(screen.getByLabelText('Confirm new password'), confirm)
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
}

async function fillPin(current: string, next: string, confirm = next) {
  await userEvent.type(await screen.findByLabelText('Current UPI PIN'), current)
  await userEvent.type(screen.getByLabelText('New UPI PIN'), next)
  await userEvent.type(screen.getByLabelText('Confirm new PIN'), confirm)
  await userEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
}

describe('profile page', () => {
  beforeEach(signInAsPriya)
  afterEach(() => useAuth.getState().signOut())

  it('is reached from the name in the top bar and shows the account', async () => {
    routes()
    renderAt(<App />, '/')
    await userEvent.click(await screen.findByRole('link', { name: /Your profile.*priya/ }))
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    const main = within(screen.getByRole('main'))
    expect(main.getByText('Priya Sharma')).toBeInTheDocument()
    expect(main.getByText('priya@demo')).toBeInTheDocument()
    expect(main.getByText('Account holder')).toBeInTheDocument()
  })

  it('changes the password and keeps this browser signed in with the new token', async () => {
    const calls = routes({ 'POST /api/me/password': [200, fresh] })
    renderAt(<App />, '/profile')
    await fillPassword('secret123', 'newpass456')
    await waitFor(() => expect(useAuth.getState().session?.token).toBe('tok-new'))
    expect(body(calls, '/api/me/password')).toEqual({ currentPassword: 'secret123', newPassword: 'newpass456' })
    expect(useToasts.getState().toasts[0]).toMatchObject({ title: 'Password changed' })
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('checks the new password before sending', async () => {
    const calls = routes()
    renderAt(<App />, '/profile')
    await fillPassword('secret123', 'short', 'shorter')
    expect(screen.getByText('Use at least 8 characters, with a letter and a number.')).toBeInTheDocument()
    expect(screen.getByText('The two new passwords do not match.')).toBeInTheDocument()
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false)
  })

  it('shows a wrong current password under that field', async () => {
    routes({ 'POST /api/me/password': [400, { error: 'wrong_password', message: 'Your current password is not right.' }] })
    renderAt(<App />, '/profile')
    await fillPassword('nottheone1', 'newpass456')
    expect(await screen.findByText('Your current password is not right.')).toBeInTheDocument()
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true')
    expect(useAuth.getState().session?.token).toBe('tok-old')
  })

  it('changes the UPI PIN', async () => {
    const calls = routes({ 'POST /api/me/pin': [200, { status: 'pin_changed' }] })
    renderAt(<App />, '/profile')
    await fillPin('4321', '8765')
    await waitFor(() => expect(useToasts.getState().toasts[0]).toMatchObject({ title: 'UPI PIN changed' }))
    expect(body(calls, '/api/me/pin')).toEqual({ currentPin: '4321', newPin: '8765' })
  })

  it('shows tries left for a wrong PIN, and the lock when it locks', async () => {
    routes({ 'POST /api/me/pin': [400, { error: 'wrong_pin', message: 'Your current UPI PIN is not right. 2 tries left before it locks.' }] })
    renderAt(<App />, '/profile')
    await fillPin('0000', '8765')
    expect(await screen.findByText(/2 tries left/)).toBeInTheDocument()

    routes({ 'POST /api/me/pin': [423, { error: 'pin_locked', message: 'Wrong PIN. Your UPI PIN is now locked; an administrator can unlock it.' }] })
    await userEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('now locked')
  })

  it('keeps the forms off for a shared demo account', async () => {
    routes({ 'GET /api/me/profile': [200, { ...profile, canChangeCredentials: false }] })
    renderAt(<App />, '/profile')
    expect(await screen.findByText(/This is a shared demo account/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change password' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Change PIN' })).toBeDisabled()
  })

  it('has no PIN form for the administrator, who has no bank account', async () => {
    useAuth.getState().signIn({ accessToken: 'tok-admin', tokenType: 'Bearer', expiresInSeconds: 3600, username: 'admin', role: 'ADMIN', vpa: null })
    routes({ 'GET /api/me/profile': [200, { username: 'admin', role: 'ADMIN', vpa: null, holderName: null, memberSince: '2026-12-01T00:00:00Z', canChangeCredentials: false }] })
    renderAt(<App />, '/profile')
    expect(await screen.findByText('Administrator')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change PIN' })).not.toBeInTheDocument()
  })
})
