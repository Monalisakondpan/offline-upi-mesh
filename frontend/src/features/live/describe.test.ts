import type { PaymentEvent } from '../../lib/types'
import { describe as describeEvent, wsUrl } from './describe'

const names = new Map([['alice@demo', 'Alice'], ['bob@demo', 'Bob']])
const event = (over: Partial<PaymentEvent> = {}): PaymentEvent => ({
  transactionId: 42, status: 'SETTLED', reason: null, senderVpa: 'bob@demo', receiverVpa: 'alice@demo',
  amount: 500, completedAt: '2026-12-23T10:00:00Z', processingMillis: 297, ...over,
})

describe('payment popups', () => {
  it('tells the receiver who paid them', () => {
    expect(describeEvent(event(), 'alice@demo', names)).toMatchObject({ tone: 'ok', title: 'Bob sent you ₹500.00', to: '/history/42' })
  })

  it('confirms to the sender, with the processing time', () => {
    expect(describeEvent(event(), 'bob@demo', names)).toMatchObject({ tone: 'ok', title: '₹500.00 to Alice settled', text: 'Processed in 297 ms once it reached the bank.' })
  })

  it('gives the reason when a payment is refused', () => {
    const e = event({ status: 'REJECTED', reason: 'Wrong UPI PIN' })
    expect(describeEvent(e, 'bob@demo', names)).toMatchObject({ tone: 'bad', title: 'Your ₹500.00 to Alice was rejected', text: 'Wrong UPI PIN' })
    expect(describeEvent(e, 'alice@demo', names)).toMatchObject({ tone: 'bad', title: 'A payment from Bob did not go through' })
  })

  it('shows an admin every payment, without a link to user pages', () => {
    const t = describeEvent(event(), null, names)
    expect(t).toMatchObject({ title: '#42 settled', text: 'Bob → Alice, ₹500.00' })
    expect(t.to).toBeUndefined()
  })

  it('connects to the same origin, secure when the page is', () => {
    expect(wsUrl({ protocol: 'http:', host: 'localhost:5180' })).toBe('ws://localhost:5180/ws')
    expect(wsUrl({ protocol: 'https:', host: 'pay.example' })).toBe('wss://pay.example/ws')
  })
})
