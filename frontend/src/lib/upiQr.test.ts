import { buildUpiUri, parseUpiUri } from './upiQr'

describe('UPI QR format', () => {
  it('builds the standard upi://pay link', () => {
    expect(buildUpiUri({ vpa: 'alice@demo', name: 'Alice Sharma' })).toBe('upi://pay?pa=alice%40demo&pn=Alice%20Sharma&cu=INR')
    expect(buildUpiUri({ vpa: 'bob@demo', amount: 250 })).toBe('upi://pay?pa=bob%40demo&am=250.00&cu=INR')
  })

  it('reads back what it builds', () => {
    expect(parseUpiUri(buildUpiUri({ vpa: 'alice@demo', name: 'Alice Sharma', amount: 99.5 }))).toEqual({
      ok: true,
      payment: { vpa: 'alice@demo', name: 'Alice Sharma', amount: 99.5 },
    })
  })

  it('reads codes made by other UPI apps', () => {
    const r = parseUpiUri('UPI://pay?pa=Shop.Owner@okbank&pn=Chai%20Point&tn=tea&am=20&cu=INR')
    expect(r).toEqual({ ok: true, payment: { vpa: 'shop.owner@okbank', name: 'Chai Point', amount: 20 } })
  })

  it('refuses anything that is not a usable UPI payment code', () => {
    expect(parseUpiUri('https://example.com')).toEqual({ ok: false, error: 'not_upi' })
    expect(parseUpiUri('upi://pay?pn=NoId')).toEqual({ ok: false, error: 'bad_vpa' })
    expect(parseUpiUri('upi://pay?pa=bob@demo&am=-5')).toEqual({ ok: false, error: 'bad_amount' })
    expect(parseUpiUri('upi://pay?pa=bob@demo&am=0')).toEqual({ ok: false, error: 'bad_amount' })
    expect(parseUpiUri('upi://pay?pa=bob@demo&cu=USD')).toEqual({ ok: false, error: 'other_currency' })
  })
})
