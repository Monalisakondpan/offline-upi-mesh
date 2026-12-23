import { useQuery } from '@tanstack/react-query'
import { Database, ExternalLink, Inbox, Layers, OctagonAlert, Workflow } from 'lucide-react'
import { useState } from 'react'
import { Card } from '../../components/ui/Card'
import { api } from '../../lib/api'
import type { Pipeline } from '../../lib/types'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/States'
import { QueueChart, type QueueSample } from './charts'
import { duplicateCacheQuery, pipelineQuery } from './queries'
import { StatTile } from './StatTile'

const MAX_SAMPLES = 90 // 3 minutes at one sample every 2 s

const TOOLS = [
  { name: 'Grafana', url: 'http://localhost:3001', text: 'Dashboards: throughput, latency, queue depth, errors' },
  { name: 'Prometheus', url: 'http://localhost:9091', text: 'The raw metrics behind the dashboards' },
  { name: 'RabbitMQ', url: 'http://localhost:15673', text: 'The queues themselves (login in docker-compose.yml)' },
]

/**
 * How a payment moves after a bridge uploads it: written to the database and
 * an outbox in one transaction, relayed to RabbitMQ, settled by workers, and
 * parked in a dead-letter queue if it keeps failing.
 */
export function PipelinePage() {
  const [samples, setSamples] = useState<QueueSample[]>([])
  // Each poll also records a queue-depth sample for the chart.
  const pipeline = useQuery({
    ...pipelineQuery,
    queryFn: async ({ signal }) => {
      const p = await api<Pipeline>('/api/admin/pipeline', { signal })
      const q = p.settlementQueue
      if (q) setSamples((s) => [...s, { at: new Date().toISOString(), messages: q.messages }].slice(-MAX_SAMPLES))
      return p
    },
  })
  const cache = useQuery(duplicateCacheQuery)
  const p = pipeline.data

  return (
    <>
      <PageHeader title="Pipeline" subtitle="Database → outbox → queue → settlement workers. Refreshed every 2 seconds." />
      {pipeline.isPending ? <Spinner label="Loading the pipeline" /> : pipeline.isError ? <ErrorNote>{pipeline.error.message}</ErrorNote> : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile icon={Workflow} label="Mode" value={p!.mode.startsWith('async') ? 'Queue' : 'Direct'} note={p!.mode} />
            <StatTile icon={Inbox} label="Waiting in queue" value={p!.settlementQueue?.messages ?? '—'} note={p!.settlementQueue ? `${p!.settlementQueue.consumers} workers listening` : 'no queue in direct mode'} />
            <StatTile icon={OctagonAlert} label="Dead letters" value={p!.deadLetterQueue?.messages ?? '—'} note="payments that kept failing, parked for a look" />
            <StatTile icon={Layers} label="Outbox backlog" value={p!.outboxUnpublished} note={`${p!.outboxEntries} entr${p!.outboxEntries === 1 ? 'y' : 'ies'} kept`} />
          </div>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
            <Card>
              <h2 className="text-lg font-bold text-ink">Queue depth</h2>
              <p className="mb-3 text-xs text-muted">Payments waiting for a settlement worker, sampled every 2 s since you opened this page. Run the load test to watch it rise and drain.</p>
              {samples.length < 2 ? <Spinner label="Collecting samples" /> : <QueueChart samples={samples} />}
            </Card>
            <div className="space-y-5">
              <Card>
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Database className="size-5 text-accent" aria-hidden /> Duplicate check</h2>
                <p className="mt-2 text-sm text-muted">
                  <span className="font-display text-2xl font-bold text-ink">{cache.data?.size ?? '—'}</span> packet fingerprints remembered in Redis, so the same payment uploaded by several bridges settles once.
                </p>
              </Card>
              <Card>
                <h2 className="text-lg font-bold text-ink">Monitoring tools</h2>
                <ul className="mt-3 space-y-2">
                  {TOOLS.map((t) => (
                    <li key={t.name}>
                      <a href={t.url} target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-xl p-2 hover:bg-raised">
                        <ExternalLink className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                        <span><span className="block text-sm font-semibold text-ink">{t.name} <span className="sr-only">(opens in a new tab)</span></span><span className="block text-xs text-muted">{t.text}</span></span>
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">Addresses for the Docker Compose setup.</p>
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  )
}
