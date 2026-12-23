import { act, screen } from '@testing-library/react'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { FakeClient } from '../../test/fakeStomp'
import { directory, page } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

const settled = { transactionId: 9, status: 'SETTLED', reason: null, senderVpa: 'bob@demo', receiverVpa: 'alice@demo', amount: 75, completedAt: '2026-12-23T10:00:00Z', processingMillis: 120 }

describe('live updates', () => {
  afterEach(() => useAuth.getState().signOut())

  it('connects with the user token and pops up their own payments', async () => {
    signInAs('USER')
    const calls = mockFetch({ 'GET /api/directory': [200, directory], 'GET /api/transactions/search': [200, page([])] })
    renderAt(<App />, '/history')
    const client = FakeClient.latest()
    expect(client.config.brokerURL).toMatch(/^ws:\/\/.+\/ws$/)
    expect(client.config.connectHeaders.Authorization).toBe('Bearer tok-alice')
    expect(screen.getByText('Connecting')).toBeInTheDocument()

    act(() => client.connect())
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect([...client.subscriptions.keys()]).toEqual(['/user/queue/payments'])

    await screen.findByText('No payments match')
    const before = calls.length
    act(() => client.emit('/user/queue/payments', settled))
    expect(await screen.findByText('Bob sent you ₹75.00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View payment' })).toHaveAttribute('href', '/history/9')
    // The cached list is refreshed straight away.
    await vi.waitFor(() => expect(calls.slice(before).some((c) => c.url.startsWith('/api/transactions/search'))).toBe(true))
  })

  it('subscribes an admin to every payment', () => {
    signInAs('ADMIN')
    mockFetch({})
    renderAt(<App />, '/admin')
    const client = FakeClient.latest()
    act(() => client.connect())
    expect([...client.subscriptions.keys()]).toEqual(['/topic/ledger'])
  })

  it('disconnects on sign out', () => {
    signInAs('USER')
    mockFetch({})
    renderAt(<App />, '/history')
    const client = FakeClient.latest()
    expect(client.active).toBe(true)
    act(() => useAuth.getState().signOut())
    expect(client.active).toBe(false)
  })
})
