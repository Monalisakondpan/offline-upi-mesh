import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { detail, directory } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'
import { timing } from './useSendFlow'

const me = { username: 'alice', role: 'USER', vpa: 'alice@demo', account: { vpa: 'alice@demo', holderName: 'Alice', balance: 1000, pinLocked: false, pinFailedAttempts: 0 } }
const PACKET = 'abcd1234-0000-4000-8000-000000000000'
const meshWith = (holders: string[]) => ({
  notYetAtBank: 1,
  devices: ['phone-sender', 'phone-stranger1', 'phone-stranger2', 'phone-stranger3', 'phone-bridge'].map((id) => ({
    deviceId: id, hasInternet: id === 'phone-bridge', packetCount: holders.includes(id) ? 1 : 0, packetIds: holders.includes(id) ? ['abcd1234'] : [],
  })),
})
const ALL = ['phone-sender', 'phone-stranger1', 'phone-stranger2', 'phone-stranger3', 'phone-bridge']

function routes(over: Record<string, [number, unknown]> = {}) {
  return mockFetch({
    'GET /api/me': [200, me],
    'GET /api/directory': [200, directory],
    'POST /api/demo/send': [200, { packetId: PACKET, ciphertextPreview: 'Qk9C...', ttl: 5, injectedAt: 'phone-sender' }],
    'POST /api/mesh/gossip': [200, { transfers: 4, deviceCounts: {} }],
    'GET /api/mesh/state': [200, meshWith(ALL)],
    'POST /api/mesh/flush': [200, { uploadsAttempted: 1, results: [{ bridgeNode: 'phone-bridge', packetId: 'abcd1234', outcome: 'ACCEPTED', reason: '', transactionId: 101 }] }],
    'GET /api/transactions/101': [200, detail()],
    ...over,
  })
}

async function fillAndSend(pin = '1234') {
  await userEvent.click(await screen.findByRole('radio', { name: /Bob/ }))
  await userEvent.type(screen.getByLabelText('Amount'), '250')
  await userEvent.type(screen.getByLabelText('UPI PIN'), pin)
  await userEvent.click(screen.getByRole('button', { name: /Send ₹250.00/ }))
}

const posted = (calls: { url: string; init?: RequestInit }[]) => calls.filter((c) => c.init?.method === 'POST').map((c) => c.url)

describe('send money', () => {
  beforeEach(() => {
    signInAs('USER')
    timing.stepMs = 0
  })
  afterEach(() => useAuth.getState().signOut())

  it('checks the form before sending anything', async () => {
    const calls = routes()
    renderAt(<App />, '/pay')
    await screen.findByRole('radio', { name: /Bob/ })
    expect(screen.queryByRole('radio', { name: /Alice/ })).not.toBeInTheDocument() // cannot pay yourself
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }))
    expect(screen.getByText('Choose who to pay.')).toBeInTheDocument()
    expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
    expect(screen.getByText('Your UPI PIN is 4 to 6 digits.')).toBeInTheDocument()
    expect(posted(calls)).toEqual([])
  })

  it('warns when the amount is more than the balance, but still allows it', async () => {
    routes()
    renderAt(<App />, '/pay')
    await userEvent.type(await screen.findByLabelText('Amount'), '5000')
    expect(screen.getByText(/More than your balance/)).toBeInTheDocument()
  })

  it('carries the payment through the mesh to the bank and shows the result', async () => {
    const calls = routes()
    renderAt(<App />, '/pay')
    await fillAndSend()
    expect(await screen.findByText('Payment settled')).toBeInTheDocument()
    expect(posted(calls)).toEqual(['/api/demo/send', '/api/mesh/gossip', '/api/mesh/flush'])
    expect(JSON.parse(calls.find((c) => c.url === '/api/demo/send')!.init!.body as string)).toEqual({ receiverVpa: 'bob@demo', amount: 250, pin: '1234' })
    expect(screen.getByRole('link', { name: 'View details' })).toHaveAttribute('href', '/history/101')
    // The picture shows every phone holding the packet.
    expect(document.querySelectorAll('[data-holds]')).toHaveLength(5)
  })

  it('shows the reason when the bank refuses it', async () => {
    routes({ 'GET /api/transactions/101': [200, detail({ status: 'REJECTED', failureReason: 'Wrong UPI PIN' })] })
    renderAt(<App />, '/pay')
    await fillAndSend('9999')
    expect(await screen.findByText('Payment refused')).toBeInTheDocument()
    expect(screen.getByText('Wrong UPI PIN')).toBeInTheDocument()
  })

  it('pauses before each stage in step-by-step mode', async () => {
    const calls = routes()
    renderAt(<App />, '/pay')
    await userEvent.click(await screen.findByRole('switch'))
    await fillAndSend()
    await userEvent.click(await screen.findByRole('button', { name: /Next: hop across the mesh/ }))
    expect(posted(calls)).toEqual(['/api/demo/send', '/api/mesh/gossip'])
    await userEvent.click(await screen.findByRole('button', { name: /Next: bridge uploads it/ }))
    expect(await screen.findByText('Payment settled')).toBeInTheDocument()
  })

  it('reports a failed upload and lets you retry', async () => {
    const calls = routes({ 'POST /api/mesh/flush': [200, { uploadsAttempted: 1, results: [{ bridgeNode: 'phone-bridge', packetId: 'abcd1234', outcome: 'ERROR', reason: 'Bank unreachable', transactionId: -1 }] }] })
    renderAt(<App />, '/pay')
    await fillAndSend()
    expect(await screen.findByRole('alert')).toHaveTextContent('Bank unreachable')
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }))
    await waitFor(() => expect(posted(calls).filter((u) => u === '/api/mesh/flush')).toHaveLength(2))
  })
})
