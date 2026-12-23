import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { useChat } from '../../store/chat'
import { detail, directory } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'

const health = { status: 'UP', database: true, ollama: true, models: { chat: true, embed: true, explainFineTuned: true }, index: { chunks: 132, embeddedChunks: 132 } }
const reply = {
  answer: 'Your balance is ₹3,139.50.',
  model: 'qwen2.5:3b',
  turns: 1,
  ms: 27460,
  steps: [
    { tool: 'get_my_account', args: {}, ok: true, ms: 453, prefetched: true, resultPreview: '{"balance": 3139.5}' },
    { tool: 'get_transaction', args: { id: 7 }, ok: true, ms: 120, prefetched: false, resultPreview: '{}' },
  ],
  sources: [{ source: 'payment-rules.md', section: 'Payment statuses' }],
}

describe('assistant', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => {
    useAuth.getState().signOut()
    useChat.getState().clear()
  })

  it('answers a suggested question and shows how it got there', async () => {
    const calls = mockFetch({ 'GET /api/ai/health': [200, health], 'POST /api/ai/chat': [200, reply] })
    renderAt(<App />, '/assistant')
    await userEvent.click(await screen.findByRole('button', { name: 'What is my balance?' }))
    expect(await screen.findByText('Your balance is ₹3,139.50.')).toBeInTheDocument()
    expect(JSON.parse(calls.find((c) => c.url === '/api/ai/chat')!.init!.body as string)).toEqual({ message: 'What is my balance?' })
    expect(screen.getByText(/How I answered · 2 tool calls, 1 source/)).toBeInTheDocument()
    expect(screen.getByText(/Read your account/)).toHaveTextContent('· 453 ms · fetched up front')
    expect(screen.getByText(/Looked up payment #7/)).toBeInTheDocument()
    expect(screen.getByText('payment-rules.md')).toBeInTheDocument()
  })

  it('sends on Enter, keeps Shift+Enter for a new line, and remembers the chat across pages', async () => {
    const calls = mockFetch({ 'GET /api/ai/health': [200, health], 'POST /api/ai/chat': [200, reply] })
    const { unmount } = renderAt(<App />, '/assistant')
    const box = await screen.findByLabelText('Your question')
    await userEvent.type(box, 'line one{Shift>}{Enter}{/Shift}line two')
    expect(calls.filter((c) => c.url === '/api/ai/chat')).toHaveLength(0)
    await userEvent.type(box, '{Enter}')
    expect(await screen.findByText('Your balance is ₹3,139.50.')).toBeInTheDocument()
    expect(JSON.parse(calls.find((c) => c.url === '/api/ai/chat')!.init!.body as string).message).toBe('line one\nline two')
    unmount()

    renderAt(<App />, '/assistant')
    expect(await screen.findByText('Your balance is ₹3,139.50.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Clear chat/ }))
    expect(screen.queryByText('Your balance is ₹3,139.50.')).not.toBeInTheDocument()
  })

  it('shows the server message when the model is down, and warns up front', async () => {
    mockFetch({
      'GET /api/ai/health': [200, { ...health, ollama: false }],
      'POST /api/ai/chat': [503, { error: 'model_unavailable', message: 'The AI model is not reachable right now.' }],
    })
    renderAt(<App />, '/assistant')
    expect(await screen.findByText(/The AI model is not available right now/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Your question'), 'hello{Enter}')
    expect(await screen.findByText('The AI model is not reachable right now.')).toBeInTheDocument()
  })

  it('can be stopped while thinking', async () => {
    mockFetch({ 'GET /api/ai/health': [200, health] })
    // A chat call that only ends when aborted.
    const real = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => url === '/api/ai/chat'
      ? new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
      : real(url, init)))
    renderAt(<App />, '/assistant')
    await userEvent.type(await screen.findByLabelText('Your question'), 'slow question{Enter}')
    expect(await screen.findByText(/Thinking…/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Stop/ }))
    expect(await screen.findByText('Stopped. Ask again whenever you like.')).toBeInTheDocument()
  })

  it('forgets the chat on sign-out', async () => {
    useChat.getState().add('alice', { role: 'user', text: 'secret question' })
    mockFetch({ 'GET /api/ai/health': [200, health], 'POST /api/auth/logout': [200, {}] })
    renderAt(<App />, '/assistant')
    expect(await screen.findByText('secret question')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(useChat.getState().threads).toEqual({})
  })
})

describe('explain this payment', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => useAuth.getState().signOut())

  it('asks the fine-tuned model only when clicked', async () => {
    const calls = mockFetch({
      'GET /api/transactions/101': [200, detail()],
      'GET /api/directory': [200, directory],
      'GET /api/ai/explain/101': [200, { paymentId: 101, explanation: 'Payment #101 went through.', model: 'upi-explainer', fineTuned: true, ms: 4179 }],
    })
    renderAt(<App />, '/history/101')
    await userEvent.click(await screen.findByRole('button', { name: 'Explain' }))
    expect(await screen.findByText('Payment #101 went through.')).toBeInTheDocument()
    expect(screen.getByText('Fine-tuned model upi-explainer · 4.2 s')).toBeInTheDocument()
    expect(calls.filter((c) => c.url === '/api/ai/explain/101')).toHaveLength(1)
  })

  it('is not offered while the payment is still in flight', async () => {
    mockFetch({ 'GET /api/transactions/8': [200, detail({ id: 8, status: 'RECEIVED', completedAt: null, history: [] })], 'GET /api/directory': [200, directory] })
    renderAt(<App />, '/history/8')
    await screen.findByText(/updates by itself/)
    expect(screen.queryByRole('button', { name: 'Explain' })).not.toBeInTheDocument()
  })

  it('offers a retry when the model fails', async () => {
    const calls = mockFetch({
      'GET /api/transactions/101': [200, detail()],
      'GET /api/directory': [200, directory],
      'GET /api/ai/explain/101': [503, { error: 'model_unavailable', message: 'The AI model is not reachable right now.' }],
    })
    renderAt(<App />, '/history/101')
    await userEvent.click(await screen.findByRole('button', { name: 'Explain' }))
    expect(await screen.findByText('The AI model is not reachable right now.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }))
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/ai/explain/101')).toHaveLength(2))
  })
})
