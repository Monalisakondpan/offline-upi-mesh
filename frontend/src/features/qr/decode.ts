/**
 * Reads a QR code from pixels. jsQR (Apache-2.0) is loaded only when the
 * scanner opens, so it adds nothing to the first page load.
 */
export async function decodeQr(pixels: ImageData): Promise<string | null> {
  const { default: jsQR } = await import('jsqr')
  return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
}

/** Pixels of an uploaded picture, scaled down so big photos decode quickly. */
export async function pixelsFromFile(file: File, maxSide = 1024): Promise<ImageData> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return ctx.getImageData(0, 0, w, h)
}
