/**
 * UPI payment QR codes, in the format every UPI app uses (NPCI's deep link):
 *
 *   upi://pay?pa=alice@demo&pn=Alice%20Sharma&am=200.00&cu=INR
 *
 * pa = payee address (UPI ID), pn = payee name, am = amount (optional), cu = currency.
 */

export interface UpiPayment {
  vpa: string
  name?: string
  /** Rupees; absent when the payer chooses the amount. */
  amount?: number
}

const VPA = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,63}$/i
const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/

export function buildUpiUri({ vpa, name, amount }: UpiPayment): string {
  const params = new URLSearchParams({ pa: vpa })
  if (name) params.set('pn', name)
  if (amount !== undefined) params.set('am', amount.toFixed(2))
  params.set('cu', 'INR')
  // URLSearchParams writes spaces as "+"; UPI apps expect %20.
  return `upi://pay?${params.toString().replace(/\+/g, '%20')}`
}

/** Why a scanned code cannot be used. */
export type ParseError = 'not_upi' | 'bad_vpa' | 'bad_amount' | 'other_currency'

export function parseUpiUri(text: string): { ok: true; payment: UpiPayment } | { ok: false; error: ParseError } {
  const trimmed = text.trim()
  if (!/^upi:\/\/pay\?/i.test(trimmed)) return { ok: false, error: 'not_upi' }
  const params = new URLSearchParams(trimmed.slice(trimmed.indexOf('?') + 1))
  const vpa = (params.get('pa') ?? '').trim().toLowerCase()
  if (!VPA.test(vpa)) return { ok: false, error: 'bad_vpa' }
  const cu = params.get('cu')
  if (cu && cu.toUpperCase() !== 'INR') return { ok: false, error: 'other_currency' }
  const am = params.get('am')
  let amount: number | undefined
  if (am) {
    if (!AMOUNT.test(am) || Number(am) <= 0) return { ok: false, error: 'bad_amount' }
    amount = Number(am)
  }
  const name = params.get('pn')?.trim() || undefined
  return { ok: true, payment: { vpa, name, amount } }
}

export const PARSE_MESSAGES: Record<ParseError, string> = {
  not_upi: 'That QR code is not a UPI payment code.',
  bad_vpa: 'That QR code has no valid UPI ID in it.',
  bad_amount: 'That QR code asks for an amount that is not valid.',
  other_currency: 'That QR code is for a currency other than rupees.',
}
