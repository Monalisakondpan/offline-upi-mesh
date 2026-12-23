import { Check, TriangleAlert, X, type LucideIcon } from 'lucide-react'

/** Payment outcomes as chart series, in stacking order (bottom first). Colours: index.css. */
export const OUTCOMES: { key: 'settled' | 'failed' | 'rejected'; label: string; color: string; icon: LucideIcon }[] = [
  { key: 'settled', label: 'Settled', color: 'var(--chart-settled)', icon: Check },
  { key: 'failed', label: 'Failed', color: 'var(--chart-failed)', icon: TriangleAlert },
  { key: 'rejected', label: 'Rejected', color: 'var(--chart-rejected)', icon: X },
]
