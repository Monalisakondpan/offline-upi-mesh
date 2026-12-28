import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  describe('receipt', () => {
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    let clicked: string[]

    beforeEach(() => {
      clicked = []
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:receipt'), revokeObjectURL: vi.fn() }))
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this.download)
      })
    })
    afterEach(() => vi.restoreAllMocks())

    function stub(receipt: () => Response) {
      const seen: { url: string; auth?: string }[] = []
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
        seen.push({ url, auth: (init?.headers as Record<string, string> | undefined)?.Authorization })
        if (url === '/api/transactions/101') return json(200, detail())
        if (url === '/api/directory') return json(200, directory)
        if (url === '/api/transactions/101/receipt') return receipt()
        return json(404, { error: 'not_found' })
      }))
      return seen
    }

    it('downloads the PDF with the sign-in token, under the server\'s file name', async () => {
      const seen = stub(() => new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="upi-receipt-101.pdf"' },
      }))
      renderAt(<App />, '/history/101')
      await userEvent.click(await screen.findByRole('button', { name: /Download receipt/ }))
      await waitFor(() => expect(clicked).toEqual(['upi-receipt-101.pdf']))
      expect(seen.find((c) => c.url.endsWith('/receipt'))?.auth).toBe('Bearer tok-alice')
    })

    it('says so when the download fails', async () => {
      stub(() => json(503, { error: 'unavailable' }))
      renderAt(<App />, '/history/101')
      await userEvent.click(await screen.findByRole('button', { name: /Download receipt/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent('The service is temporarily unavailable.')
      expect(clicked).toEqual([])
    })
  })
})
