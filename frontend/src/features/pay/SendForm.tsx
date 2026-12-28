import { useQuery } from '@tanstack/react-query'
import { QrCode, ScanLine, Send, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { SecretField } from '../../components/ui/Field'
import { formatINR, initials } from '../../lib/format'
import { contactsQuery, meQuery } from '../../lib/queries'
import type { UpiPayment } from '../../lib/upiQr'
import { ScanQrDialog } from '../qr/ScanQrDialog'
import type { SendInput } from './useSendFlow'

const QUICK = [100, 500, 1000]

interface Props {
  initial?: SendInput
  stepByStep: boolean
  onStepByStep: (v: boolean) => void
  onSubmit: (input: SendInput) => void
}

export function SendForm({ initial, stepByStep, onStepByStep, onSubmit }: Props) {
  const me = useQuery(meQuery).data
  const contacts = useQuery(contactsQuery).data ?? []
  const payees = contacts.filter((c) => c.vpa !== me?.vpa)

  const [to, setTo] = useState(initial?.receiverVpa ?? '')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [pin, setPin] = useState('')
  const [tried, setTried] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanNote, setScanNote] = useState<{ ok: boolean; text: string } | null>(null)

  /** A scanned UPI QR fills in the payee and, if the code asks for one, the amount. */
  function applyScan(p: UpiPayment) {
    setScanning(false)
    if (p.vpa === me?.vpa) {
      setScanNote({ ok: false, text: 'That is your own QR code. Scan the code of the person you want to pay.' })
      return
    }
    const payee = payees.find((c) => c.vpa === p.vpa)
    if (!payee) {
      setScanNote({ ok: false, text: `No account with the UPI ID ${p.vpa} in this demo bank.` })
      return
    }
    setTo(payee.vpa)
    if (p.amount !== undefined) setAmount(String(p.amount))
    setScanNote({
      ok: true,
      text: `From the QR code: ${payee.holderName}${p.amount !== undefined ? `, ${formatINR(p.amount)}` : ''}. Check it, then enter your PIN.`,
    })
  }

  const value = Number(amount)
  const errors = {
    to: !to ? 'Choose who to pay.' : null,
    amount: !amount ? 'Enter an amount.' : !/^\d+(\.\d{1,2})?$/.test(amount) || value <= 0 ? 'Enter an amount like 250 or 99.50.' : null,
    pin: !/^\d{4,6}$/.test(pin) ? 'Your UPI PIN is 4 to 6 digits.' : null,
  }
  const balance = me?.account?.balance
  const overBalance = balance !== undefined && !errors.amount && value > balance

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (errors.to || errors.amount || errors.pin) return
    onSubmit({ receiverVpa: to, amount: value, pin })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <fieldset>
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-medium text-ink">Pay to</legend>
          <button type="button" onClick={() => setScanning(true)} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold text-ink hover:border-accent">
            <ScanLine className="size-3.5" aria-hidden /> Scan QR
          </button>
        </div>
        {scanNote && (
          <p role="status" className={`mt-2 flex items-start gap-1.5 text-xs ${scanNote.ok ? 'text-ink' : 'text-bad-text'}`}>
            <QrCode className="mt-px size-3.5 shrink-0" aria-hidden /> {scanNote.text}
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {payees.map((c) => (
            <label
              key={c.vpa}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                to === c.vpa ? 'border-accent bg-raised' : 'border-line hover:border-accent/60'
              }`}
            >
              <input type="radio" name="payee" value={c.vpa} checked={to === c.vpa} onChange={() => setTo(c.vpa)} className="sr-only" />
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent">
                {initials(c.holderName)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{c.holderName}</span>
                <span className="block truncate text-xs text-muted">{c.vpa}</span>
              </span>
            </label>
          ))}
        </div>
        {tried && errors.to && <p className="mt-1.5 text-xs text-bad-text">{errors.to}</p>}
        {scanning && <ScanQrDialog onResult={applyScan} onClose={() => setScanning(false)} />}
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor="amount" className="block text-sm font-medium text-ink">Amount</label>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-display text-2xl text-muted">₹</span>
          <input
            id="amount"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="0"
            aria-invalid={tried && !!errors.amount}
            aria-describedby="amount-help"
            className="w-full rounded-xl border border-line bg-bg py-3 pr-4 pl-10 font-display text-3xl font-bold text-ink tabular-nums placeholder:text-subtle focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(String(q))} className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted hover:border-accent hover:text-ink">
              {formatINR(q).replace('.00', '')}
            </button>
          ))}
          <span id="amount-help" className="ml-auto text-xs text-muted">
            {balance !== undefined && `Balance ${formatINR(balance)}`}
          </span>
        </div>
        {tried && errors.amount && <p className="text-xs text-bad-text">{errors.amount}</p>}
        {overBalance && (
          <p className="flex items-center gap-1.5 text-xs text-warn-text">
            <TriangleAlert className="size-3.5" aria-hidden /> More than your balance. Your phone will still send it (it is offline), and the bank will refuse it.
          </p>
        )}
      </div>

      <SecretField
        label="UPI PIN"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        hint="Demo PIN: 1234. Try a wrong one: your phone cannot check it offline, so the bank rejects it later."
      />
      {tried && errors.pin && <p className="-mt-4 text-xs text-bad-text">{errors.pin}</p>}

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line p-3">
        <span>
          <span className="block text-sm font-medium text-ink">Step by step</span>
          <span className="block text-xs text-muted">Pause at each stage, to explain what is happening.</span>
        </span>
        <input type="checkbox" role="switch" checked={stepByStep} onChange={(e) => onStepByStep(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-raised transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-on-accent" />
      </label>

      <Button type="submit" className="w-full py-3 text-base">
        <Send className="size-4" aria-hidden /> Send{!errors.amount && ` ${formatINR(value)}`}
      </Button>
    </form>
  )
}
