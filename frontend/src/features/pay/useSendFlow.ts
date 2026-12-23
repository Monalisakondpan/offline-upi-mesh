import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import type { FlushResponse, MeshState, SendResponse } from '../../lib/types'

/** How long each animation plays before the next step. Tests set it to 0. */
export const timing = { stepMs: 1100 }
const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

export interface SendInput {
  receiverVpa: string
  amount: number
  pin: string
}

export type Stage = 'idle' | 'encrypting' | 'encrypted' | 'hopping' | 'hopped' | 'uploading' | 'settling' | 'error'

export interface FlowState {
  stage: Stage
  input?: SendInput
  packet?: SendResponse
  /** Devices holding this payment's packet. */
  holders: string[]
  txId?: number
  error?: string
  /** Which stage failed, so it can be retried. */
  failedAt?: 'encrypting' | 'hopping' | 'uploading'
}

const IDLE: FlowState = { stage: 'idle', holders: [] }

/**
 * Drives one payment through the mesh, the way the phones would:
 *   1. encrypt  POST /api/demo/send     the sender's phone encrypts and keeps it
 *   2. hop      POST /api/mesh/gossip   nearby phones copy it over Bluetooth
 *   3. upload   POST /api/mesh/flush    the phone with 4G uploads it to the bank
 *   4. settle   the bank settles it; the page follows the transaction from here
 * Automatic by default; step by step pauses before 2 and 3 for a "Next" click.
 */
export function useSendFlow(stepByStep: boolean) {
  const [state, setState] = useState<FlowState>(IDLE)
  const run = useRef(0)
  const manual = useRef(stepByStep)
  useEffect(() => {
    manual.current = stepByStep
  }, [stepByStep])
  useEffect(() => () => void run.current++, [])

  const fail = useCallback((id: number, failedAt: FlowState['failedAt'], e: unknown) => {
    if (run.current !== id) return
    setState((s) => ({ ...s, stage: 'error', failedAt, error: e instanceof Error ? e.message : String(e) }))
  }, [])

  const upload = useCallback(async (id: number, packet: SendResponse) => {
    setState((s) => ({ ...s, stage: 'uploading', error: undefined }))
    try {
      const [flush] = await Promise.all([api<FlushResponse>('/api/mesh/flush', { method: 'POST' }), sleep(timing.stepMs)])
      if (run.current !== id) return
      const mine = flush.results.find((r) => r.packetId === packet.packetId.slice(0, 8))
      if (!mine) throw new Error('The bridge phone did not have your payment to upload. Try again.')
      if (mine.transactionId < 0) throw new Error(mine.reason || `The bank answered ${mine.outcome}.`)
      setState((s) => ({ ...s, stage: 'settling', txId: mine.transactionId }))
    } catch (e) {
      fail(id, 'uploading', e)
    }
  }, [fail])

  const hop = useCallback(async (id: number, packet: SendResponse) => {
    setState((s) => ({ ...s, stage: 'hopping', error: undefined }))
    try {
      await api('/api/mesh/gossip', { method: 'POST' })
      await sleep(timing.stepMs)
      const mesh = await api<MeshState>('/api/mesh/state')
      if (run.current !== id) return
      const short = packet.packetId.slice(0, 8)
      const holders = mesh.devices.filter((d) => d.packetIds.includes(short)).map((d) => d.deviceId)
      setState((s) => ({ ...s, stage: 'hopped', holders }))
      if (!holders.includes('phone-bridge')) throw new Error('Your payment has not reached a phone with internet yet. Try another hop.')
      if (!manual.current) {
        await sleep(timing.stepMs)
        if (run.current === id) await upload(id, packet)
      }
    } catch (e) {
      fail(id, 'hopping', e)
    }
  }, [fail, upload])

  const start = useCallback(async (input: SendInput) => {
    const id = ++run.current
    setState({ stage: 'encrypting', input, holders: [] })
    try {
      const packet = await api<SendResponse>('/api/demo/send', {
        method: 'POST',
        body: { receiverVpa: input.receiverVpa, amount: input.amount, pin: input.pin },
      })
      if (run.current !== id) return
      setState((s) => ({ ...s, stage: 'encrypted', packet, holders: ['phone-sender'] }))
      if (!manual.current) {
        await sleep(timing.stepMs)
        if (run.current === id) await hop(id, packet)
      }
    } catch (e) {
      fail(id, 'encrypting', e)
    }
  }, [fail, hop])

  /** Step by step: run the next stage. After an error: retry the stage that failed. */
  const next = useCallback(() => {
    const { stage, packet, failedAt, input } = state
    if (stage === 'error' && failedAt === 'encrypting' && input) return void start(input)
    if (!packet) return
    if (stage === 'encrypted' || (stage === 'error' && failedAt === 'hopping')) return void hop(run.current, packet)
    if (stage === 'hopped' || (stage === 'error' && failedAt === 'uploading')) return void upload(run.current, packet)
  }, [state, start, hop, upload])

  const reset = useCallback(() => {
    run.current++
    setState(IDLE)
  }, [])

  return { state, start, next, reset }
}
