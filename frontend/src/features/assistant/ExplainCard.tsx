import { useQuery } from '@tanstack/react-query'
import { RotateCcw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorNote } from '../../components/ui/States'
import { api } from '../../lib/api'
import type { Explanation } from '../../lib/types'

/**
 * A plain-language explanation of one payment from the fine-tuned model
 * (upi-explainer). Only asked for on click, then cached for the session.
 */
export function ExplainCard({ id }: { id: number }) {
  const [asked, setAsked] = useState(false)
  const explain = useQuery({
    queryKey: ['ai', 'explain', id],
    queryFn: ({ signal }) => api<Explanation>(`/api/ai/explain/${id}`, { signal }),
    enabled: asked,
    staleTime: Infinity,
    retry: false,
  })

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-raised text-accent">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="font-semibold text-ink">Explain this payment</p>
          {!asked ? (
            <>
              <p className="mt-1 text-sm text-muted">A plain-language summary from the AI model fine-tuned for this.</p>
              <Button variant="secondary" className="mt-3" onClick={() => setAsked(true)}>
                <Sparkles className="size-4" aria-hidden /> Explain
              </Button>
            </>
          ) : explain.isFetching ? (
            <p className="mt-2 text-sm text-muted" role="status">Asking the model… usually a few seconds.</p>
          ) : explain.isError ? (
            <div className="mt-2 space-y-2">
              <ErrorNote>{explain.error.message}</ErrorNote>
              <Button variant="ghost" onClick={() => void explain.refetch()}><RotateCcw className="size-4" aria-hidden /> Try again</Button>
            </div>
          ) : explain.data ? (
            <>
              <p className="mt-2 text-sm text-ink">{explain.data.explanation}</p>
              <p className="mt-2 text-xs text-muted">
                {explain.data.fineTuned ? `Fine-tuned model ${explain.data.model}` : `Base model ${explain.data.model} (the fine-tuned one is not installed)`} · {(explain.data.ms / 1000).toFixed(1)} s
              </p>
            </>
          ) : null}
        </div>
      </div>
    </Card>
  )
}
