import { Check, Info, X } from 'lucide-react'
import { Link } from 'react-router'
import { useToasts } from '../../store/toasts'

const ICON = {
  ok: { icon: Check, className: 'bg-ok text-[#16131f]' },
  bad: { icon: X, className: 'bg-bad text-[#16131f]' },
  info: { icon: Info, className: 'bg-info text-[#16131f]' },
}

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 md:bottom-6"
    >
      {toasts.map((t) => {
        const { icon: Icon, className } = ICON[t.tone]
        return (
          <div key={t.id} role="status" className="toast-in pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xl shadow-black/20">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${className}`}>
              <Icon className="size-4" aria-hidden strokeWidth={2.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t.title}</p>
              {t.text && <p className="mt-0.5 text-sm text-muted">{t.text}</p>}
              {t.to && (
                <Link to={t.to} onClick={() => dismiss(t.id)} className="mt-1 inline-block text-sm font-semibold text-accent hover:underline">
                  View payment
                </Link>
              )}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-muted hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )
      })}
    </section>
  )
}
