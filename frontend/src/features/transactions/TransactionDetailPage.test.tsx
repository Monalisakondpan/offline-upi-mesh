import { screen } from '@testing-library/react'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { detail, directory } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

describe('payment detail page', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => useAuth.getState().signOut())

  it('shows the amount, the parties and the journey step by step', async () => {
    mockFetch({ 'GET /api/transactions/101': [200, detail()], 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history/101')
    expect(await screen.findByText('₹250.00')).toBeInTheDocument()
    expect(screen.getByText(/You paid/)).toHaveTextContent('You paid Bob')
    const steps = screen.getAllByRole('listitem').map((li) => li.querySelector('p')?.textContent)
    expect(steps).toEqual(['Signed and encrypted', 'Reached the bank', 'Opened and verified', 'Settled'])
    expect(screen.getByText(/Carried across the mesh in 3 hops, then uploaded by phone-bridge/)).toBeInTheDocument()
    expect(screen.getByText('3 min 5 s')).toBeInTheDocument() // time offline
  })

  it('explains a rejection', async () => {
    mockFetch({
      'GET /api/transactions/7': [200, detail({
        id: 7, status: 'REJECTED', failureReason: 'Insufficient funds',
        history: [
          { from: null, to: 'RECEIVED', reason: null, at: '2026-12-19T10:03:05Z' },
          { from: 'RECEIVED', to: 'DECRYPTED', reason: null, at: '2026-12-19T10:03:05.400Z' },
          { from: 'DECRYPTED', to: 'REJECTED', reason: 'Insufficient funds', at: '2026-12-19T10:03:06Z' },
        ],
      })],
      'GET /api/directory': [200, directory],
    })
    renderAt(<App />, '/history/7')
    expect(await screen.findByRole('note')).toHaveTextContent('Reason: Insufficient funds')
    expect(screen.getByText(/^Payment refused/)).toBeInTheDocument()
  })

  it('shows the steps still to come while a payment is in flight', async () => {
    mockFetch({
      'GET /api/transactions/8': [200, detail({ id: 8, status: 'RECEIVED', completedAt: null, history: [{ from: null, to: 'RECEIVED', reason: null, at: '2026-12-19T10:03:05Z' }] })],
      'GET /api/directory': [200, directory],
    })
    renderAt(<App />, '/history/8')
    expect(await screen.findByText(/updates by itself/)).toBeInTheDocument()
    expect(screen.getByText('Settlement')).toHaveTextContent('(not yet)')
  })

  it("does not reveal whether someone else's payment exists", async () => {
    mockFetch({ 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history/999')
    expect(await screen.findByRole('alert')).toHaveTextContent('Payment #999 was not found, or it is not one of yours.')
  })
})
