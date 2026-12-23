import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

const state = {
  notYetAtBank: 2,
  devices: [
    { deviceId: 'phone-sender', hasInternet: false, packetCount: 2, packetIds: ['aaaa1111', 'bbbb2222'] },
    { deviceId: 'phone-stranger1', hasInternet: false, packetCount: 0, packetIds: [] },
    { deviceId: 'phone-stranger2', hasInternet: false, packetCount: 0, packetIds: [] },
    { deviceId: 'phone-stranger3', hasInternet: false, packetCount: 0, packetIds: [] },
    { deviceId: 'phone-bridge', hasInternet: true, packetCount: 1, packetIds: ['aaaa1111'] },
  ],
}
const routes = {
  'GET /api/mesh/state': [200, state],
  'POST /api/mesh/gossip': [200, { transfers: 4, deviceCounts: {} }],
  'POST /api/mesh/flush': [200, { uploadsAttempted: 1, results: [{ bridgeNode: 'phone-bridge', packetId: 'aaaa1111', outcome: 'ACCEPTED', reason: '', transactionId: 55 }] }],
  'POST /api/mesh/reset': [200, { status: 'ok' }],
} satisfies Record<string, [number, unknown]>

describe('mesh page', () => {
  afterEach(() => useAuth.getState().signOut())

  it('shows what each phone holds', async () => {
    signInAs('USER')
    mockFetch(routes)
    renderAt(<App />, '/mesh')
    expect(await screen.findByRole('img', { name: /Sender: 2, .*Bridge \(4G\): 1/ })).toBeInTheDocument()
    expect(screen.getByText(/exist only on phones/)).toHaveTextContent('2 payments exist only on phones')
    expect(screen.getByLabelText('Has internet')).toBeInTheDocument()
  })

  it('runs a gossip round and a bridge upload', async () => {
    signInAs('USER')
    mockFetch(routes)
    renderAt(<App />, '/mesh')
    await userEvent.click(await screen.findByRole('button', { name: /Gossip round/ }))
    expect(await screen.findByText('4 packet copies moved between phones.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Bridge upload/ }))
    expect(await screen.findByText(/Accepted, settling/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '#55' })).toHaveAttribute('href', '/history/55')
  })

  it('lets only an admin reset, after confirming', async () => {
    signInAs('USER')
    mockFetch(routes)
    const { unmount } = renderAt(<App />, '/mesh')
    await screen.findByRole('button', { name: /Gossip round/ })
    expect(screen.queryByRole('button', { name: /Reset mesh/ })).not.toBeInTheDocument()
    unmount()

    useAuth.getState().signOut()
    signInAs('ADMIN')
    const calls = mockFetch(routes)
    renderAt(<App />, '/mesh')
    await userEvent.click(await screen.findByRole('button', { name: /Reset mesh/ }))
    expect(calls.some((c) => c.url === '/api/mesh/reset')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    expect(await screen.findByText(/Every phone was emptied/)).toBeInTheDocument()
  })
})
