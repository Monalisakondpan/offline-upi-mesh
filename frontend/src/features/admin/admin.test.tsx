import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { detail, directory, page, summary } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

const stats = { total: 25721, inFlight: 2, byStatus: { RECEIVED: 1, DECRYPTED: 1, SETTLED: 25532, REJECTED: 16, FAILED: 171 } }
const minute = (i: number) => new Date(Date.UTC(2026, 11, 23, 10, i)).toISOString()
const activity = Array.from({ length: 60 }, (_, i) => ({ minute: minute(i), settled: i === 59 ? 3 : 0, rejected: i === 59 ? 1 : 0, failed: 0, settledAmount: i === 59 ? 750 : 0 }))
const accounts = [
  { vpa: 'alice@demo', holderName: 'Alice', balance: 3000, pinLocked: true, pinFailedAttempts: 3 },
  { vpa: 'bob@demo', holderName: 'Bob', balance: 6000, pinLocked: false, pinFailedAttempts: 1 },
]
const routes = {
  'GET /api/admin/stats': [200, stats],
  'GET /api/admin/activity': [200, activity],
  'GET /api/accounts': [200, accounts],
  'GET /api/directory': [200, directory],
  'GET /api/transactions/search': [200, page([summary({ id: 77, senderVpa: 'carol@demo', receiverVpa: 'bob@demo', amount: 40 })])],
  'POST /api/admin/accounts/alice%40demo/unlock-pin': [200, { ...accounts[0], pinLocked: false, pinFailedAttempts: 0 }],
  'POST /api/admin/reconcile': [200, { at: '2026-12-23T10:00:00Z', accounts: 2, mismatches: 0, totalBalance: 9000, details: [
    { vpa: 'alice@demo', balance: 3000, expected: 3000, ok: true }, { vpa: 'bob@demo', balance: 6000, expected: 6000, ok: true }] }],
  'GET /api/admin/pipeline': [200, { mode: 'async (RabbitMQ)', outboxUnpublished: 0, outboxEntries: 5, settlementQueue: { consumers: 4, messages: 12 }, deadLetterQueue: { consumers: 0, messages: 1 } }],
  'GET /api/admin/idempotency': [200, { size: 42 }],
  'GET /api/transactions/77': [200, detail({ id: 77, senderVpa: 'carol@demo', receiverVpa: 'bob@demo' })],
} satisfies Record<string, [number, unknown]>

describe('admin console', () => {
  beforeEach(() => signInAs('ADMIN'))
  afterEach(() => useAuth.getState().signOut())

  it('overview: headline numbers, activity with a table view, latest payments', async () => {
    const calls = mockFetch(routes)
    renderAt(<App />, '/admin')
    expect(await screen.findByText('25,721')).toBeInTheDocument()
    expect(screen.getByText('99.3%')).toBeInTheDocument()
    expect(screen.getByText('187')).toBeInTheDocument() // refused = 16 + 171
    expect(screen.getByText('₹9,000')).toBeInTheDocument() // money in the system

    await userEvent.click(await screen.findByRole('button', { name: 'Show as table' }))
    const table = screen.getByRole('table', { name: 'Finished payments per minute' })
    expect(within(table).getAllByRole('row')).toHaveLength(2) // header + the one busy minute
    expect(within(table).getByText('₹750.00')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: '3 h' }))
    await waitFor(() => expect(calls.some((c) => c.url === '/api/admin/activity?minutes=180')).toBe(true))

    expect(screen.getByRole('link', { name: '77' })).toHaveAttribute('href', '/history/77')
    expect(screen.getByText('Carol → Bob')).toBeInTheDocument()
  })

  it('accounts: unlock a locked PIN and run reconciliation', async () => {
    const calls = mockFetch(routes)
    renderAt(<App />, '/admin/accounts')
    await userEvent.click(await screen.findByRole('button', { name: /Unlock PIN/ }))
    expect(await screen.findByText("Alice's UPI PIN is unlocked")).toBeInTheDocument()
    expect(calls.some((c) => c.url === '/api/admin/accounts/alice%40demo/unlock-pin' && c.init?.method === 'POST')).toBe(true)
    expect(screen.getByText('OK · 1 wrong try')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Run check/ }))
    expect(await screen.findByText('All 2 accounts match the ledger')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Matches')).toHaveLength(2)
  })

  it('pipeline: queue, workers, dead letters, duplicate cache and tools', async () => {
    mockFetch(routes)
    renderAt(<App />, '/admin/pipeline')
    expect(await screen.findByText('4 workers listening')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Grafana/ })).toHaveAttribute('href', 'http://localhost:3001')
  })

  it('all payments: everyone, without the sent/received filter', async () => {
    mockFetch(routes)
    renderAt(<App />, '/admin/payments')
    expect(await screen.findByRole('heading', { name: 'All payments' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Direction' })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Carol → Bob.*₹40\.00.*Settled/ })).toBeInTheDocument()
  })

  it('payment detail names both parties for an admin', async () => {
    mockFetch(routes)
    renderAt(<App />, '/history/77')
    expect(await screen.findByText(/paid/)).toHaveTextContent('Carol paid Bob')
    expect(screen.getByRole('link', { name: /Back to all payments/ })).toHaveAttribute('href', '/admin/payments')
  })
})
