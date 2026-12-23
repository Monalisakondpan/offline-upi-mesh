import { useLive } from '../../store/live'

const LOOK = {
  live: { dot: 'bg-ok', label: 'Live', title: 'Live updates are on: payments appear the moment they settle.' },
  connecting: { dot: 'bg-warn animate-pulse', label: 'Connecting', title: 'Connecting to live updates…' },
  offline: { dot: 'bg-subtle', label: 'Offline', title: 'Live updates are off. Pages still refresh when you open them.' },
}

export function LiveIndicator() {
  const status = useLive((s) => s.status)
  const { dot, label, title } = LOOK[status]
  return (
    <span className="flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted" title={title}>
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      <span className="sr-only sm:not-sr-only">{label}</span>
      <span className="sr-only">: {title}</span>
    </span>
  )
}
