import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Radio, RotateCcw, Share2, Wifi, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { api } from '../../lib/api'
import type { FlushResponse, GossipResponse, MeshState } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { DEVICES, deviceLabel } from './devices'
import { MeshStage, type Motion } from './MeshStage'

const meshQuery = { queryKey: ['mesh'], queryFn: ({ signal }: { signal: AbortSignal }) => api<MeshState>('/api/mesh/state', { signal }) }

type Last =
  | { kind: 'gossip'; transfers: number }
  | { kind: 'flush'; result: FlushResponse }
  | { kind: 'reset' }

const OUTCOME: Record<string, string> = {
  ACCEPTED: 'Accepted, settling',
  SETTLED: 'Settled',
  REJECTED: 'Rejected',
  DUPLICATE_DROPPED: 'Already at the bank (duplicate ignored)',
  ERROR: 'Upload failed',
}

/**
 * The whole simulated mesh, shared by everyone using the demo: which phone
 * holds how many packets, refreshed every 3 s, with the two things phones do
 * (gossip and upload) as buttons. Admins can also empty it.
 */
export function MeshPage() {
  const role = useAuth((s) => s.session?.role)
  const queryClient = useQueryClient()
  const mesh = useQuery({ ...meshQuery, refetchInterval: 3000 })
  const [motion, setMotion] = useState<{ m: Motion; key: number } | null>(null)
  const [last, setLast] = useState<Last | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const play = (m: Motion) => setMotion((p) => ({ m, key: (p?.key ?? 0) + 1 }))
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['mesh'] })

  const gossip = useMutation({
    mutationFn: () => api<GossipResponse>('/api/mesh/gossip', { method: 'POST' }),
    onMutate: () => {
      const holders = mesh.data?.devices.filter((d) => d.packetCount > 0).map((d) => d.deviceId) ?? []
      play({ kind: 'gossip', from: holders, to: DEVICES.map((d) => d.id) })
    },
    onSuccess: (r) => setLast({ kind: 'gossip', transfers: r.transfers }),
    onSettled: refresh,
  })
  const flush = useMutation({
    mutationFn: () => api<FlushResponse>('/api/mesh/flush', { method: 'POST' }),
    onMutate: () => play({ kind: 'upload' }),
    onSuccess: (result) => {
      setLast({ kind: 'flush', result })
      void queryClient.invalidateQueries({ queryKey: ['transactions'] })
    },
    onSettled: refresh,
  })
  const reset = useMutation({
    mutationFn: () => api('/api/mesh/reset', { method: 'POST' }),
    onSuccess: () => setLast({ kind: 'reset' }),
    onSettled: () => {
      setConfirmReset(false)
      void refresh()
    },
  })
  const error = gossip.error ?? flush.error ?? reset.error

  const counts = Object.fromEntries(mesh.data?.devices.map((d) => [d.deviceId, d.packetCount]) ?? [])
  const summary = mesh.data?.devices.map((d) => `${deviceLabel(d.deviceId)}: ${d.packetCount}`).join(', ')

  return (
    <>
      <PageHeader
        title="The mesh"
        subtitle="Five simulated phones shared by everyone in the demo. Four are offline; the bridge has 4G."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => gossip.mutate()} loading={gossip.isPending}>
              <Share2 className="size-4" aria-hidden /> Gossip round
            </Button>
            <Button onClick={() => flush.mutate()} loading={flush.isPending}>
              <Radio className="size-4" aria-hidden /> Bridge upload
            </Button>
          </div>
        }
      />
      {error && <div className="mb-5"><ErrorNote>{error.message}</ErrorNote></div>}

      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          {mesh.isPending ? (
            <Spinner label="Loading the mesh" />
          ) : mesh.isError ? (
            <ErrorNote>{mesh.error.message}</ErrorNote>
          ) : (
            <>
              <MeshStage counts={counts} motion={motion?.m} motionKey={motion?.key} bank={flush.isPending ? 'busy' : 'idle'} label={`Packets held per phone. ${summary}.`} />
              <p className="mt-2 text-center text-sm text-muted">
                <span className="font-semibold text-ink">{mesh.data.notYetAtBank}</span> payment{mesh.data.notYetAtBank === 1 ? '' : 's'} exist only on phones, not yet at the bank.
              </p>
            </>
          )}
        </Card>

        <div className="space-y-5">
          <Card aria-live="polite">
            <h2 className="text-lg font-bold text-ink">Last action</h2>
            {!last ? (
              <p className="mt-2 text-sm text-muted">
                <strong className="text-ink">Gossip round</strong>: every phone copies every packet it holds to every phone in range.{' '}
                <strong className="text-ink">Bridge upload</strong>: the phone with 4G uploads all it holds. Send a payment from{' '}
                <Link to="/pay" className="font-semibold text-accent hover:underline">Send</Link> to watch one go through.
              </p>
            ) : last.kind === 'gossip' ? (
              <p className="mt-2 text-sm text-muted">{last.transfers === 0 ? 'Nothing new to copy: every phone already holds every packet.' : `${last.transfers} packet cop${last.transfers === 1 ? 'y' : 'ies'} moved between phones.`}</p>
            ) : last.kind === 'reset' ? (
              <p className="mt-2 text-sm text-muted">Every phone was emptied and the bank's duplicate memory cleared.</p>
            ) : last.result.results.length === 0 ? (
              <p className="mt-2 text-sm text-muted">The bridge holds nothing to upload. Run a gossip round first.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {last.result.results.map((r) => (
                  <li key={r.packetId} className="flex items-center justify-between gap-3 rounded-lg bg-bg px-3 py-2">
                    <span className="font-mono text-xs text-muted">{r.packetId}</span>
                    <span className="text-right text-ink">
                      {OUTCOME[r.outcome] ?? r.outcome}
                      {r.transactionId > 0 && (role === 'USER'
                        ? <> · <Link to={`/history/${r.transactionId}`} className="font-semibold text-accent hover:underline">#{r.transactionId}</Link></>
                        : <> · #{r.transactionId}</>)}
                      {r.reason && <span className="block text-xs text-muted">{r.reason}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-lg font-bold text-ink">Phones</h2>
            <ul className="mt-3 divide-y divide-line">
              {(mesh.data?.devices ?? []).map((d) => (
                <li key={d.deviceId} className="flex items-center gap-3 py-2.5">
                  {d.hasInternet ? <Wifi className="size-4 text-ok-text" aria-label="Has internet" /> : <WifiOff className="size-4 text-subtle" aria-label="Offline" />}
                  <span className="flex-1 text-sm font-medium text-ink">{deviceLabel(d.deviceId)}</span>
                  <span className="text-sm text-muted tabular-nums">{d.packetCount} packet{d.packetCount === 1 ? '' : 's'}</span>
                </li>
              ))}
            </ul>
            {role === 'ADMIN' && (
              <div className="mt-4 border-t border-line pt-4">
                {confirmReset ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-ink">Empty every phone?</span>
                    <Button variant="secondary" onClick={() => reset.mutate()} loading={reset.isPending}>Yes, reset</Button>
                    <Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button>
                  </div>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirmReset(true)}>
                    <RotateCcw className="size-4" aria-hidden /> Reset mesh
                  </Button>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
