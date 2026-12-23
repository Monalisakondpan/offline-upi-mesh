import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowUp, Bot, Square, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/States'
import { api } from '../../lib/api'
import { initials } from '../../lib/format'
import type { AiHealth, ChatAnswer } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { useChat, type ChatMessage } from '../../store/chat'
import { AnswerDetails } from './AnswerDetails'

const MAX_CHARS = 500
const EMPTY: ChatMessage[] = []
const SUGGESTIONS = {
  USER: ['What is my balance?', 'Why was my last payment refused?', 'How does paying without internet work?', 'What happens if I type a wrong UPI PIN?'],
  ADMIN: ['How many payments have failed so far?', 'How does the settlement queue work?', 'What does reconciliation check?', 'Why can a payment be rejected?'],
}

export function AssistantPage() {
  const session = useAuth((s) => s.session)!
  const user = session.username
  const messages = useChat((s) => s.threads[user]) ?? EMPTY
  const add = useChat((s) => s.add)
  const clear = useChat((s) => s.clear)
  const health = useQuery({ queryKey: ['ai', 'health'], queryFn: ({ signal }) => api<AiHealth>('/api/ai/health', { signal }), staleTime: 30_000 })

  const [text, setText] = useState('')
  const controller = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const ask = useMutation({
    mutationFn: (message: string) => {
      controller.current = new AbortController()
      return api<ChatAnswer>('/api/ai/chat', { method: 'POST', body: { message }, signal: controller.current.signal })
    },
    onMutate: (message) => add(user, { role: 'user', text: message }),
    onSuccess: (reply) => add(user, { role: 'assistant', text: reply.answer, reply }),
    onError: (e) => add(user, { role: 'error', text: e instanceof DOMException && e.name === 'AbortError' ? 'Stopped. Ask again whenever you like.' : e.message }),
  })

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages.length, ask.isPending])

  function send(message: string) {
    const m = message.trim()
    if (!m || ask.isPending) return
    setText('')
    ask.mutate(m.slice(0, MAX_CHARS))
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    send(text)
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(text)
    }
  }

  const h = health.data
  const offline = health.isError || (h && (!h.ollama || !h.models.chat))

  return (
    <>
      <PageHeader
        title="Assistant"
        subtitle="Ask about your payments or how the system works. It reads your data with your permissions and cites the help documents it used."
        actions={messages.length > 0 && (
          <Button variant="ghost" onClick={() => clear(user)} disabled={ask.isPending}>
            <Trash2 className="size-4" aria-hidden /> Clear chat
          </Button>
        )}
      />
      {offline && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn-text">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          The AI model is not available right now (is Ollama running?). Questions will fail until it is back.
        </div>
      )}

      <Card className="flex min-h-[60vh] flex-col p-0">
        <div className="flex-1 space-y-5 overflow-y-auto p-5" aria-live="polite" aria-busy={ask.isPending}>
          {messages.length === 0 && !ask.isPending && (
            <div className="flex flex-col items-center py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-raised text-accent"><Bot className="size-7" aria-hidden /></span>
              <p className="mt-4 font-semibold text-ink">Ask me anything about UPI Mesh</p>
              <p className="mt-1 max-w-md text-sm text-muted">The model runs on this computer (Ollama, no cloud), so an answer can take 20–40 seconds.</p>
              <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTIONS[session.role].map((q) => (
                  <button key={q} type="button" onClick={() => send(q)} className="rounded-full border border-line px-3.5 py-2 text-sm text-ink hover:border-accent">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => <Message key={m.id} m={m} who={user} />)}
          {ask.isPending && <Thinking onStop={() => controller.current?.abort()} />}
          <div ref={endRef} />
        </div>

        <form onSubmit={onSubmit} className="border-t border-line p-3 sm:p-4">
          <div className="flex items-end gap-2">
            <label htmlFor="question" className="sr-only">Your question</label>
            <textarea
              id="question"
              rows={1}
              value={text}
              maxLength={MAX_CHARS}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              placeholder="Ask a question…"
              className="max-h-40 min-h-11 flex-1 resize-y rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus:border-accent focus:outline-none"
            />
            <Button type="submit" disabled={!text.trim() || ask.isPending} aria-label="Send question" className="size-11 p-0">
              <ArrowUp className="size-5" aria-hidden />
            </Button>
          </div>
          <p className="mt-1.5 flex justify-between text-xs text-muted">
            <span>Enter to send, Shift+Enter for a new line. Each question is answered on its own.</span>
            <span className="tabular-nums">{text.length}/{MAX_CHARS}</span>
          </p>
        </form>
      </Card>
    </>
  )
}

function Message({ m, who }: { m: ChatMessage; who: string }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end gap-3">
        <p className="max-w-[80%] rounded-2xl rounded-tr-md bg-accent px-4 py-2.5 text-sm whitespace-pre-wrap text-on-accent">{m.text}</p>
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised text-xs font-bold text-ink">{initials(who)}</span>
      </div>
    )
  }
  return (
    <div className="flex gap-3">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised text-accent"><Bot className="size-4" /></span>
      <div className="max-w-[85%] min-w-0">
        {m.role === 'error' ? (
          <p role="alert" className="rounded-2xl rounded-tl-md border border-bad/40 bg-bad/10 px-4 py-2.5 text-sm text-bad-text">{m.text}</p>
        ) : (
          <>
            <p className="sr-only">Assistant:</p>
            <p className="rounded-2xl rounded-tl-md bg-raised px-4 py-2.5 text-sm whitespace-pre-wrap text-ink">{m.text}</p>
            <AnswerDetails reply={m.reply} />
          </>
        )}
      </div>
    </div>
  )
}

/** Shown while the model works: how long it has been, and a way to stop. */
function Thinking({ onStop }: { onStop: () => void }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <div className="flex items-center gap-3" role="status">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised text-accent"><Bot className="size-4" /></span>
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-md bg-raised px-4 py-2.5 text-sm text-muted">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${i * 150}ms` }} />)}
        </span>
        Thinking… <span className="tabular-nums">{seconds} s</span>
        <button type="button" onClick={onStop} className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink hover:bg-surface">
          <Square className="size-3" aria-hidden /> Stop
        </button>
      </div>
    </div>
  )
}
