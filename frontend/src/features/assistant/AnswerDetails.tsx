import { BookOpen, ChevronDown, Wrench } from 'lucide-react'
import type { AgentStep, ChatAnswer } from '../../lib/types'

const TOOL: Record<string, (args: Record<string, unknown>) => string> = {
  get_my_account: () => 'Read your account',
  list_my_transactions: (a) => `Listed your payments${a.status ? ` (${String(a.status).toLowerCase()})` : ''}`,
  get_transaction: (a) => `Looked up payment #${String(a.id ?? '?')}`,
  search_docs: () => 'Searched the help documents',
  get_system_stats: () => 'Read system statistics',
}

function label(s: AgentStep) {
  return TOOL[s.tool]?.(s.args) ?? s.tool
}

/**
 * "How I answered": the tools the agent called and the help-document sections
 * it drew on, so an answer can be checked against the data, not just trusted.
 */
export function AnswerDetails({ reply }: { reply: ChatAnswer }) {
  return (
    <details className="group mt-3 rounded-xl border border-line bg-bg text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 font-semibold text-muted hover:text-ink">
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />
        How I answered · {reply.steps.length} tool call{reply.steps.length === 1 ? '' : 's'}, {reply.sources.length} source{reply.sources.length === 1 ? '' : 's'}
      </summary>
      <div className="space-y-3 border-t border-line px-3 py-3">
        {reply.steps.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-ink"><Wrench className="size-3.5" aria-hidden /> Tools</p>
            <ol className="space-y-1.5">
              {reply.steps.map((s, i) => (
                <li key={i}>
                  <details>
                    <summary className="cursor-pointer text-ink">
                      {s.ok ? '✓' : '✗'} {label(s)} <span className="text-muted">· {s.ms} ms{s.prefetched ? ' · fetched up front' : ''}</span>
                    </summary>
                    <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-surface p-2 font-mono text-[0.7rem] whitespace-pre-wrap text-muted">{s.resultPreview}</pre>
                  </details>
                </li>
              ))}
            </ol>
          </div>
        )}
        {reply.sources.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-ink"><BookOpen className="size-3.5" aria-hidden /> Sources (retrieved from the docs)</p>
            <ul className="space-y-1 text-muted">
              {reply.sources.map((s) => <li key={`${s.source}#${s.section}`}><span className="text-ink">{s.source}</span> › {s.section}</li>)}
            </ul>
          </div>
        )}
        <p className="text-muted">Model {reply.model} · {reply.turns} model turn{reply.turns === 1 ? '' : 's'} · {(reply.ms / 1000).toFixed(1)} s</p>
      </div>
    </details>
  )
}
