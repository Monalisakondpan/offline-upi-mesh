/** Decorative mesh of phones: nodes linked by faint lines, one highlighted path. */
const NODES: [number, number][] = [
  [60, 300], [170, 210], [150, 380], [280, 290], [300, 150], [400, 370], [430, 230], [540, 300], [520, 130],
]
const LINKS: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7], [6, 8], [4, 8]]
const PATH = [0, 1, 3, 6, 8]

export function MeshArt({ className }: { className?: string }) {
  const hot = new Set(PATH.slice(1).map((n, i) => `${PATH[i]}-${n}`))
  return (
    <svg viewBox="0 0 600 460" className={className} aria-hidden>
      {LINKS.map(([a, b]) => {
        const [x1, y1] = NODES[a]!
        const [x2, y2] = NODES[b]!
        const on = hot.has(`${a}-${b}`)
        return (
          <line
            key={`${a}-${b}`}
            x1={x1} y1={y1} x2={x2} y2={y2}
            stroke={on ? 'var(--accent)' : 'var(--subtle)'}
            strokeWidth={on ? 2.5 : 1.2}
            strokeDasharray={on ? '6 6' : undefined}
            opacity={on ? 1 : 0.5}
          />
        )
      })}
      {NODES.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 11} y={y - 18} width="22" height="36" rx="5" fill="var(--raised)" stroke={PATH.includes(i) ? 'var(--accent)' : 'var(--subtle)'} strokeWidth="1.5" />
          <circle cx={x} cy={y + 11} r="2" fill="var(--subtle)" />
        </g>
      ))}
    </svg>
  )
}
