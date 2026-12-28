import { encode } from 'uqr'

/** The QR matrix as one SVG path ("M x y h1 v1 h-1 z" per dark module). */
export function qrPath(value: string, border: number): { size: number; d: string } {
  const qr = encode(value, { ecc: 'M', border })
  let d = ''
  qr.data.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x} ${y}h1v1h-1z` }))
  return { size: qr.size, d }
}

/** A standalone SVG file of the QR, for "Download QR". */
export function qrSvgFile(value: string): string {
  const { size, d } = qrPath(value, 4)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 10}" height="${size * 10}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#16131f"/></svg>`
}
