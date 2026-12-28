import { Download, QrCode as QrIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { TextField } from '../../components/ui/Field'
import { formatINR } from '../../lib/format'
import { buildUpiUri } from '../../lib/upiQr'
import type { Account } from '../../lib/types'
import { QrCode } from './QrCode'
import { qrSvgFile } from './qrSvg'

const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/

/** "Receive money": your UPI QR code, optionally asking for an amount. */
export function ReceiveCard({ account }: { account: Account }) {
  const [amount, setAmount] = useState('')
  const valid = amount === '' || (AMOUNT.test(amount) && Number(amount) > 0)
  const value = buildUpiUri({
    vpa: account.vpa,
    name: account.holderName,
    amount: valid && amount ? Number(amount) : undefined,
  })

  function download() {
    const url = URL.createObjectURL(new Blob([qrSvgFile(value)], { type: 'image/svg+xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `upi-qr-${account.vpa.split('@')[0]}${valid && amount ? `-${amount}` : ''}.svg`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <Card>
      <div className="flex items-center gap-2">
        <QrIcon className="size-5 text-accent" aria-hidden />
        <h2 className="text-lg font-bold text-ink">Receive money</h2>
      </div>
      <p className="mt-1 text-sm text-muted">Anyone can scan this on the Send page to pay you. It uses the standard UPI QR format.</p>
      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <QrCode
          value={value}
          label={`UPI QR code for ${account.vpa}${valid && amount ? `, asking for ${formatINR(Number(amount))}` : ''}`}
          className="size-44 shrink-0 border border-line p-1"
        />
        <div className="w-full space-y-3">
          <TextField
            label="Ask for an amount (optional)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 250"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            error={valid ? undefined : 'Enter an amount like 250 or 99.50.'}
            hint={amount && valid ? `The payer's form will fill in ${formatINR(Number(amount))}.` : 'Leave empty to let the payer choose.'}
          />
          <Button variant="secondary" onClick={download} className="w-full">
            <Download className="size-4" aria-hidden /> Download QR
          </Button>
        </div>
      </div>
    </Card>
  )
}
