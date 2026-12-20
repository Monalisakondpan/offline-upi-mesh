import { Hammer } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { PageHeader } from '../components/ui/States'

/** Placeholder for pages built in later parts (F2–F5). */
export function ComingSoon({ title, part, text }: { title: string; part: string; text: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-raised text-accent">
          <Hammer className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-ink">Arriving in part {part}</p>
          <p className="mt-1 text-sm text-muted">{text}</p>
        </div>
      </Card>
    </>
  )
}
