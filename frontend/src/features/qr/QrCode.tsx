import { useMemo } from 'react'
import { qrPath } from './qrSvg'

/**
 * A QR code drawn as one SVG path. Always dark on white, in both themes:
 * scanners need the contrast, and a light border ("quiet zone") around it.
 */
export function QrCode({ value, label, className = '' }: { value: string; label: string; className?: string }) {
  const { size, d } = useMemo(() => qrPath(value, 2), [value])
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={`rounded-xl bg-white ${className}`}
      data-qr-value={value}
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={d} fill="#16131f" />
    </svg>
  )
}
