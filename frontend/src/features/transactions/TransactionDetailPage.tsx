import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, Copy, FileDown } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { ErrorNote, Spinner } from '../../components/ui/States'
import { Button } from '../../components/ui/Button'
import { ApiError, downloadFile } from '../../lib/api'
import { formatDateTime, formatDuration, formatINR } from '../../lib/format'
import { directoryQuery, isFinal, transactionQuery } from '../../lib/queries'
import type { Transaction, TxStatus } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { ExplainCard } from '../assistant/ExplainCard'
import { Timeline } from './Timeline'

export function TransactionDetailPage() {
  const { id = '' } = useParams()
  const tx = useQuery(transactionQuery(id))
  const names = useQuery(directoryQuery).data
  const myVpa = useAuth((s) => s.session?.vpa) ?? ''
  const admin = useAuth((s) => s.session?.role) === 'ADMIN'

  return (
    <>
      <Link to={admin ? '/admin/payments' : '/history'} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Back to {admin ? 'all payments' : 'history'}
      </Link>
      {tx.isPending ? (
        <Spinner label="Loading payment" />
      ) : tx.isError ? (
        <ErrorNote>
          {tx.error instanceof ApiError && tx.error.status === 404
            ? `Payment #${id} was not found, or it is not one of yours.`
            : tx.error.message}
        </ErrorNote>
      ) : (
        <Detail tx={tx.data} myVpa={myVpa} names={names} />
      )}
    </>
  )
}

const HEADLINE: Record<TxStatus, string> = {
  SETTLED: 'Money moved',
  REJECTED: 'Payment refused',
  FAILED: 'Payment could not be processed',
  RECEIVED: 'On its way',
  DECRYPTED: 'On its way',
}

function Detail({ tx, myVpa, names }: { tx: Transaction; myVpa: string; names: Map<string, string> | undefined }) {
  const sent = tx.senderVpa === myVpa
  const other = sent ? tx.receiverVpa : tx.senderVpa
  const name = (vpa: string) => names?.get(vpa) ?? vpa

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-5">
        <Card className="bg-raised p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              {!myVpa ? (
                <><span className="font-semibold text-ink">{name(tx.senderVpa)}</span> paid <span className="font-semibold text-ink">{name(tx.receiverVpa)}</span></>
              ) : (
                <>{sent ? 'You paid' : 'You received from'} <span className="font-semibold text-ink">{name(other)}</span></>
              )}
            </p>
            <StatusBadge status={tx.status} />
          </div>
          <p className="mt-3 font-display text-5xl font-bold text-ink tabular-nums">{formatINR(tx.amount)}</p>
          <p className="mt-2 text-sm text-muted">
            {HEADLINE[tx.status]}
            {tx.completedAt && ` · ${formatDateTime(tx.completedAt)}`}
          </p>
          {tx.failureReason && (
            <p role="note" className="mt-4 rounded-xl border border-bad/40 bg-bad/10 px-3.5 py-2.5 text-sm text-bad-text">
              <span className="font-semibold">Reason:</span> {tx.failureReason}
            </p>
          )}
          {!isFinal(tx.status) && (
            <p className="mt-4 text-xs text-muted" aria-live="polite">This page updates by itself until the payment finishes.</p>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-ink">What happened</h2>
          <Timeline tx={tx} senderName={name(tx.senderVpa)} />
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <h2 className="text-lg font-bold text-ink">Details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Transaction">#{tx.id}</Row>
            <Row label="From">{name(tx.senderVpa)} <span className="text-muted">({tx.senderVpa})</span></Row>
            <Row label="To">{name(tx.receiverVpa)} <span className="text-muted">({tx.receiverVpa})</span></Row>
            <Row label="Signed on phone">{formatDateTime(tx.signedAt)}</Row>
            <Row label="Reached the bank">{formatDateTime(tx.receivedAt)}</Row>
            <Row label="Time offline">{formatDuration(tx.signedAt, tx.receivedAt)}</Row>
            <Row label="Mesh hops">{tx.hopCount}</Row>
            <Row label="Uploaded by">{tx.bridgeNodeId ?? '—'}</Row>
            <Row label="Packet fingerprint"><Fingerprint hash={tx.packetHash} /></Row>
          </dl>
          <ReceiptButton id={tx.id} />
        </Card>
        {isFinal(tx.status) && <ExplainCard id={tx.id} />}
      </div>
    </div>
  )
}

/** Downloads the bank's PDF receipt for this payment. */
function ReceiptButton({ id }: { id: number }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function download() {
    setBusy(true)
    setError(null)
    try {
      await downloadFile(`/api/transactions/${id}/receipt`, `upi-receipt-${id}.pdf`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-5">
      <Button variant="secondary" onClick={download} loading={busy} className="w-full">
        {!busy && <FileDown className="size-4" aria-hidden />} Download receipt (PDF)
      </Button>
      {error && <p role="alert" className="mt-2 text-xs text-bad-text">{error}</p>}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </div>
  )
}

/** The SHA-256 of the encrypted packet, shortened, with a copy button. */
function Fingerprint({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(hash)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      }}
      className="inline-flex items-center gap-1.5 font-mono text-xs text-ink hover:text-accent"
      aria-label="Copy packet fingerprint"
      title={hash}
    >
      {hash.slice(0, 10)}…{hash.slice(-6)}
      {copied ? <Check className="size-3.5 text-accent" aria-hidden /> : <Copy className="size-3.5 text-muted" aria-hidden />}
    </button>
  )
}
