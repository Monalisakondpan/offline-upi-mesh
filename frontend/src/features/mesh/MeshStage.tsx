import { BANK, DEVICES } from './devices'

export type Motion =
  | { kind: 'gossip'; from: string[]; to: string[] }
  | { kind: 'upload' }

interface Props {
  /** Packets held per device (a number badge appears when above zero). */
  counts?: Record<string, number>
  /** Devices holding the packet being followed: drawn highlighted. */
  highlight?: string[]
  /** Packets in flight. Change `motionKey` to replay. */
  motion?: Motion | null
  motionKey?: number
  bank?: 'idle' | 'busy' | 'ok' | 'bad'
  label: string
}

const pos = (id: string) => DEVICES.find((d) => d.id === id)!
const MOVE = '1s'

/**
 * The mesh as a picture: phones in Bluetooth range of each other (dotted lines),
 * the bridge with 4G, and the bank. Packets glide along the lines; reduced-motion
 * users see the result without the glide.
 */
export function MeshStage({ counts = {}, highlight = [], motion = null, motionKey = 0, bank = 'idle', label }: Props) {
  const lit = new Set(highlight)
  const pairs = DEVICES.flatMap((a, i) => DEVICES.slice(i + 1).map((b) => [a, b] as const))
  const flights =
    motion?.kind === 'gossip'
      ? motion.from.flatMap((f) => motion.to.filter((t) => t !== f).map((t) => [pos(f), pos(t)] as const))
      : []
  const bridge = pos('phone-bridge')
  const bankStroke = bank === 'ok' ? 'var(--ok)' : bank === 'bad' ? 'var(--bad)' : bank === 'busy' ? 'var(--accent)' : 'var(--subtle)'

  return (
    <svg viewBox="0 0 690 330" role="img" aria-label={label} className="h-auto w-full">
      {pairs.map(([a, b]) => (
        <line key={`${a.id}-${b.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--subtle)" strokeWidth="1.2" strokeDasharray="2 6" opacity="0.6" />
      ))}
      <line x1={bridge.x} y1={bridge.y} x2={BANK.x} y2={BANK.y} stroke={bank === 'idle' ? 'var(--subtle)' : 'var(--accent)'} strokeWidth="2" strokeDasharray="8 6" />
      <text x={(bridge.x + BANK.x) / 2 + 14} y={(bridge.y + BANK.y) / 2 - 6} fontSize="12" fill="var(--muted)">internet</text>

      {/* The bank */}
      <g transform={`translate(${BANK.x} ${BANK.y})`}>
        {bank === 'busy' && <circle r="44" fill="none" stroke="var(--accent)" strokeWidth="2" className="bank-pulse" />}
        <path d="M-30 -10 L0 -30 L30 -10 Z" fill="var(--raised)" stroke={bankStroke} strokeWidth="2" strokeLinejoin="round" />
        <rect x="-28" y="-10" width="56" height="34" rx="3" fill="var(--raised)" stroke={bankStroke} strokeWidth="2" />
        {[-16, 0, 16].map((x) => (
          <rect key={x} x={x - 3} y="-4" width="6" height="22" rx="1" fill={bankStroke} opacity="0.7" />
        ))}
        <text y="46" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--text)">Bank</text>
      </g>

      {DEVICES.map((d) => {
        const n = counts[d.id] ?? 0
        const on = lit.has(d.id)
        return (
          <g key={d.id} transform={`translate(${d.x} ${d.y})`} data-device={d.id} data-holds={on || undefined}>
            {on && <rect x="-23" y="-33" width="46" height="66" rx="12" fill="var(--accent)" opacity="0.18" />}
            <rect x="-16" y="-26" width="32" height="52" rx="7" fill="var(--raised)" stroke={on ? 'var(--accent)' : 'var(--subtle)'} strokeWidth={on ? 2.5 : 1.5} />
            <rect x="-11" y="-19" width="22" height="32" rx="2" fill={on ? 'var(--accent)' : 'var(--bg)'} opacity={on ? 0.55 : 1} />
            <circle cy="19" r="2.2" fill="var(--subtle)" />
            {d.id === 'phone-bridge' &&
              [8, 14].map((r) => (
                <path key={r} d={`M ${-r} ${-32 - r / 2} Q 0 ${-40 - r} ${r} ${-32 - r / 2}`} fill="none" stroke="var(--ok)" strokeWidth="2" strokeLinecap="round" />
              ))}
            {n > 0 && (
              <g transform="translate(17 -26)">
                <circle r="10" fill="var(--accent)" />
                <text y="4" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--on-accent)">{n > 99 ? '99+' : n}</text>
              </g>
            )}
            <text y="46" textAnchor="middle" fontSize="12" fill="var(--muted)">{d.label}</text>
          </g>
        )
      })}

      <g key={motionKey} className="mesh-packet">
        {flights.map(([a, b]) => (
          <Packet key={`${a.id}-${b.id}`} path={`M${a.x} ${a.y} L${b.x} ${b.y}`} />
        ))}
        {motion?.kind === 'upload' && <Packet path={`M${bridge.x} ${bridge.y} L${BANK.x} ${BANK.y}`} />}
      </g>
    </svg>
  )
}

function Packet({ path }: { path: string }) {
  return (
    <g>
      <circle r="7" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2">
        <animateMotion dur={MOVE} path={path} fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" />
        <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur="1.2s" fill="freeze" />
      </circle>
    </g>
  )
}
