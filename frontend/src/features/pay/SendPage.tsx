import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Circle, LoaderCircle, Lock, Radio, RotateCcw, Share2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorNote, PageHeader } from '../../components/ui/States'
import { formatDuration, formatINR } from '../../lib/format'
import { directoryQuery, isFinal, transactionQuery } from '../../lib/queries'
import type { Transaction } from '../../lib/types'
import { MeshStage, type Motion } from '../mesh/MeshStage'
import { DEVICES, deviceLabel } from '../mesh/devices'
import { SendForm } from './SendForm'
import { useSendFlow, type FlowState } from './useSendFlow'

export function SendPage() {
  const [stepByStep, setStepByStep] = useState(false)
  const { state, start, next, reset } = useSendFlow(stepByStep)
  const names = useQuery(directoryQuery).data
  const tx = useQuery({ ...transactionQuery(String(state.txId ?? '')), enabled: state.txId !== undefined })
  const queryClient = useQueryClient()
  const finished = tx.data && isFinal(tx.data.status) ? tx.data : undefined

  useEffect(() => {
    if (finished) {
      void queryClient.invalidateQueries({ queryKey: ['me'] })
      void queryClient.invalidateQueries({ queryKey: ['transactions', 'search'] })
    }
  }, [finished, queryClient])

  const payee = state.input ? (names?.get(state.input.receiverVpa) ?? state.input.receiverVpa) : ''

  return (
    <>
      <PageHeader title="Send money" subtitle="Works without internet: your payment travels phone to phone until one of them can reach the bank." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.25fr]">
        <Card className="p-6">
          {state.stage === 'idle' ? (
            <SendForm stepByStep={stepByStep} onStepByStep={setStepByStep} onSubmit={start} />
          ) : finished ? (
            <Result tx={finished} payee={payee} onAgain={reset} />
          ) : (
            <Progress state={state} payee={payee} stepByStep={stepByStep} onNext={next} onCancel={reset} txStatus={tx.data?.status} />
          )}
        </Card>
        <Card className="lg:sticky lg:top-24">
          <Stage state={state} tx={tx.data} />
        </Card>
      </div>
    </>
  )
}

/** The picture on the right, following the payment's packet. */
function Stage({ state, tx }: { state: FlowState; tx: Transaction | undefined }) {
  const { stage } = state
  const motion: Motion | null =
    stage === 'hopping'
      ? { kind: 'gossip', from: ['phone-sender'], to: DEVICES.map((d) => d.id) }
      : stage === 'uploading'
        ? { kind: 'upload' }
        : null
  const bank = tx && isFinal(tx.status) ? (tx.status === 'SETTLED' ? 'ok' : 'bad') : stage === 'uploading' || stage === 'settling' ? 'busy' : 'idle'
  const counts = Object.fromEntries(state.holders.map((h) => [h, 1]))
  const where = state.holders.length ? `Held by: ${state.holders.map(deviceLabel).join(', ')}.` : 'No payment in the mesh yet.'
  return (
    <>
      <MeshStage counts={counts} highlight={state.holders} motion={motion} motionKey={stage === 'hopping' ? 1 : stage === 'uploading' ? 2 : 0} bank={bank} label={`The mesh. ${where} Bank: ${bank}.`} />
      <p className="mt-2 text-center text-xs text-muted">
        Dotted lines: phones in Bluetooth range. Only the bridge has internet. Every phone carries the packet, but none can read it: it is encrypted for the bank.
      </p>
      {state.packet && (
        <div className="mt-4 rounded-xl border border-line bg-bg p-3">
          <p className="text-xs font-semibold text-muted">What the strangers' phones see</p>
          <p className="mt-1 font-mono text-xs break-all text-ink">{state.packet.ciphertextPreview}</p>
        </div>
      )}
    </>
  )
}

const STEPS = [
  { key: 'encrypt', title: 'Encrypt on your phone', text: 'Amount, payee and PIN are locked with the bank\u2019s public key.', icon: Lock },
  { key: 'hop', title: 'Hop across the mesh', text: 'Nearby phones copy it over Bluetooth, each hop using up one of its 5 lives.', icon: Share2 },
  { key: 'upload', title: 'Bridge uploads it', text: 'The first phone with internet sends it to the bank.', icon: Radio },
  { key: 'settle', title: 'Bank settles it', text: 'The bank decrypts, checks the PIN and balance, then moves the money.', icon: Check },
] as const

function stepIndex(stage: FlowState['stage'], failedAt?: string): number {
  switch (stage) {
    case 'encrypting': return 0
    case 'encrypted': case 'hopping': return 1
    case 'hopped': case 'uploading': return 2
    case 'settling': return 3
    case 'error': return failedAt === 'encrypting' ? 0 : failedAt === 'hopping' ? 1 : 2
    default: return 0
  }
}

function Progress({ state, payee, stepByStep, onNext, onCancel, txStatus }: {
  state: FlowState; payee: string; stepByStep: boolean; onNext: () => void; onCancel: () => void; txStatus?: string
}) {
  const current = stepIndex(state.stage, state.failedAt)
  const busy = ['encrypting', 'hopping', 'uploading', 'settling'].includes(state.stage)
  const waiting = state.stage === 'encrypted' || state.stage === 'hopped'
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (state.stage !== 'settling') return
    const t = window.setTimeout(() => setSlow(true), 20_000)
    return () => window.clearTimeout(t)
  }, [state.stage])

  return (
    <div>
      <p className="text-sm text-muted">Sending</p>
      <p className="font-display text-4xl font-bold text-ink tabular-nums">{state.input && formatINR(state.input.amount)}</p>
      <p className="mt-1 text-sm text-muted">to <span className="font-semibold text-ink">{payee}</span></p>

      <ol className="mt-6 space-y-4" aria-label="Progress">
        {STEPS.map((s, i) => {
          const done = i < current
          const active = i === current
          const failed = active && state.stage === 'error'
          return (
            <li key={s.key} className="flex gap-3" aria-current={active ? 'step' : undefined}>
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                failed ? 'bg-bad text-[#16131f]' : done ? 'bg-accent text-on-accent' : active ? 'border-2 border-accent text-accent' : 'border border-dashed border-subtle text-subtle'
              }`}>
                {failed ? <X className="size-4" aria-hidden /> : done ? <Check className="size-4" aria-hidden /> : active && busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : active ? <s.icon className="size-4" aria-hidden /> : <Circle className="size-3" aria-hidden />}
              </span>
              <div className="pt-1">
                <p className={`text-sm font-semibold ${done || active ? 'text-ink' : 'text-muted'}`}>
                  {s.title}
                  <span className="sr-only">{failed ? ' (failed)' : done ? ' (done)' : active ? ' (in progress)' : ' (to come)'}</span>
                </p>
                <p className="text-xs text-muted">{s.text}</p>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="mt-6 space-y-3" aria-live="polite">
        {state.stage === 'error' && <ErrorNote>{state.error}</ErrorNote>}
        {state.stage === 'settling' && (
          <p className="text-sm text-muted">
            The bank has it{txStatus === 'DECRYPTED' ? ' and is checking it' : ''}. Waiting for settlement…
            {slow && <> Taking longer than usual: it will finish in the background, and you will get a notification. <Link to="/history" className="font-semibold text-accent hover:underline">Open history</Link></>}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {(waiting && stepByStep) || state.stage === 'error' ? (
            <Button onClick={onNext}>
              {state.stage === 'error' ? <><RotateCcw className="size-4" aria-hidden /> Try again</> : <>Next: {STEPS[current]!.title.toLowerCase()} <ArrowRight className="size-4" aria-hidden /></>}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onCancel}>{state.stage === 'error' ? 'Start over' : 'Stop watching'}</Button>
        </div>
        {!stepByStep && busy && <p className="text-xs text-muted">Playing automatically. Turn on "Step by step" before sending to pause at each stage.</p>}
      </div>
    </div>
  )
}

function Result({ tx, payee, onAgain }: { tx: Transaction; payee: string; onAgain: () => void }) {
  const ok = tx.status === 'SETTLED'
  return (
    <div className="text-center" role="status">
      <span className={`mx-auto flex size-16 items-center justify-center rounded-full ${ok ? 'bg-ok' : 'bg-bad'} text-[#16131f]`}>
        {ok ? <Check className="size-8" aria-hidden strokeWidth={3} /> : <X className="size-8" aria-hidden strokeWidth={3} />}
      </span>
      <h2 className="mt-4 text-2xl font-bold text-ink">{ok ? 'Payment settled' : tx.status === 'REJECTED' ? 'Payment refused' : 'Payment failed'}</h2>
      <p className="mt-2 font-display text-4xl font-bold text-ink tabular-nums">{formatINR(tx.amount)}</p>
      <p className="mt-1 text-sm text-muted">{ok ? 'sent to' : 'to'} <span className="font-semibold text-ink">{payee}</span></p>
      {tx.failureReason && <p className="mt-4 rounded-xl border border-bad/40 bg-bad/10 px-3.5 py-2.5 text-sm text-bad-text">{tx.failureReason}</p>}
      <p className="mt-4 text-xs text-muted">
        {tx.hopCount} hop{tx.hopCount === 1 ? '' : 's'} · {formatDuration(tx.signedAt, tx.completedAt ?? tx.receivedAt)} from your phone to {ok ? 'settled' : 'answer'} · transaction #{tx.id}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to={`/history/${tx.id}`} className="inline-flex items-center gap-2 rounded-xl border border-line bg-raised px-4 py-2.5 text-sm font-semibold text-ink hover:border-accent">
          View details
        </Link>
        <Button onClick={onAgain}>Send another</Button>
      </div>
    </div>
  )
}
