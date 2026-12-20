/** Original mark: three linked nodes, the packet's path through the mesh. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--raised)" />
      <path d="M9 21 L16 10 L23 21 Z" fill="none" stroke="var(--subtle)" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="10" r="3.2" fill="var(--accent)" />
      <circle cx="9" cy="21" r="3.2" fill="var(--text)" />
      <circle cx="23" cy="21" r="3.2" fill="var(--text)" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-lg font-bold tracking-tight text-ink">UPI Mesh</span>
    </span>
  )
}
