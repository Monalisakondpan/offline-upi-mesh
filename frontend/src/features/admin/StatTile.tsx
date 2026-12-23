import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '../../components/ui/Card'

/** A headline number. Not every figure needs a chart. */
export function StatTile({ label, value, note, icon: Icon }: { label: string; value: ReactNode; note?: ReactNode; icon: LucideIcon }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-muted">
        <Icon className="size-4" aria-hidden /> {label}
      </p>
      <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </Card>
  )
}
