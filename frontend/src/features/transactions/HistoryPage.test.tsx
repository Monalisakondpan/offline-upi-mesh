import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { directory, page, summary } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

const searches = (calls: { url: string }[]) =>
  calls.filter((c) => c.url.startsWith('/api/transactions/search')).map((c) => Object.fromEntries(new URL(c.url, 'http://x').searchParams))

describe('history page', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => useAuth.getState().signOut())

  it('lists payments with names, direction, amount and status', async () => {
    mockFetch({
      'GET /api/transactions/search': [200, page([
        summary({ id: 2, senderVpa: 'carol@demo', receiverVpa: 'alice@demo', amount: 80 }),
        summary({ id: 1, status: 'REJECTED', failureReason: 'Insufficient funds', amount: 9000 }),
      ])],
      'GET /api/directory': [200, directory],
    })
    renderAt(<App />, '/history')
    expect(await screen.findByRole('link', { name: /Received ₹80.00 from Carol, settled/ })).toHaveAttribute('href', '/history/2')
    expect(screen.getByRole('link', { name: /Sent ₹9,000.00 to Bob, rejected/ })).toBeInTheDocument()
    expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument()
  })

  it('sends the chosen filters to the server and keeps them in the address bar', async () => {
    const calls = mockFetch({ 'GET /api/transactions/search': [200, page([summary()])], 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history')
    await screen.findByText('Showing 1–1 of 1')

    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Direction' })).getByRole('radio', { name: 'Sent' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Processing' }))
    await waitFor(() => expect(searches(calls).at(-1)).toMatchObject({ direction: 'SENT', status: 'RECEIVED,DECRYPTED', page: '0' }))
    expect(screen.getByRole('radio', { name: 'Processing' })).toHaveAttribute('aria-checked', 'true')

    await userEvent.type(screen.getByRole('searchbox'), 'bob')
    await waitFor(() => expect(searches(calls).at(-1)).toMatchObject({ q: 'bob', direction: 'SENT' }))
    // Debounced: typing three letters does not send three searches.
    expect(searches(calls).filter((s) => s.q?.startsWith('b')).length).toBe(1)
  })

  it('reads filters from the URL, so a filtered view can be bookmarked', async () => {
    const calls = mockFetch({ 'GET /api/transactions/search': [200, page([summary()])], 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history?status=FAILED&direction=RECEIVED&page=2')
    await waitFor(() => expect(searches(calls)[0]).toMatchObject({ status: 'FAILED', direction: 'RECEIVED', page: '2' }))
  })

  it('pages forward and back', async () => {
    const calls = mockFetch({
      'GET /api/transactions/search': [200, page([summary()], { totalItems: 20, totalPages: 2 })],
      'GET /api/directory': [200, directory],
    })
    renderAt(<App />, '/history')
    await userEvent.click(await screen.findByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(searches(calls).at(-1)).toMatchObject({ page: '1' }))
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    // Page 1 is still cached, so going back shows it without asking the server again.
    expect(await screen.findByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(searches(calls).filter((s) => s.page === '0')).toHaveLength(1)
  })

  it('says so when nothing matches, and offers to clear the filters', async () => {
    mockFetch({ 'GET /api/transactions/search': [200, page([])], 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history?status=FAILED')
    expect(await screen.findByText('No payments match')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })
})
