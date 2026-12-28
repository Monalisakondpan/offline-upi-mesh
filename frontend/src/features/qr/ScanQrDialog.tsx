import { Camera, ImageUp, X } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { PARSE_MESSAGES, parseUpiUri, type UpiPayment } from '../../lib/upiQr'
import { decodeQr, pixelsFromFile } from './decode'

interface Props {
  onResult: (payment: UpiPayment) => void
  onClose: () => void
}

type CameraState = 'starting' | 'on' | 'unavailable' | 'denied'

/**
 * Scan a UPI QR code with the camera, or read one from a picture (handy on a
 * laptop: screenshot someone's code and upload it). Everything happens in the
 * browser; no image leaves the device.
 */
export function ScanQrDialog({ onResult, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [camera, setCamera] = useState<CameraState>(() => (hasCamera() ? 'starting' : 'unavailable'))
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const done = useRef(false)

  // Hand back the first valid UPI code; explain anything else. Kept in a ref so
  // the camera loop, started once, always calls the latest version.
  const handle = useRef<(text: string | null, fromUpload: boolean) => void>(() => {})
  useEffect(() => {
    handle.current = (text, fromUpload) => {
      if (done.current) return
      if (text === null) {
        if (fromUpload) setError('No QR code found in that picture. Try a sharper or closer one.')
        return
      }
      const parsed = parseUpiUri(text)
      if (!parsed.ok) {
        setError(PARSE_MESSAGES[parsed.error])
        return
      }
      done.current = true
      onResult(parsed.payment)
    }
  })

  // Focus starts on the close button; Escape closes.
  useEffect(() => closeRef.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Camera: look for a code a few times a second until one is found.
  useEffect(() => {
    if (!hasCamera()) return
    let stream: MediaStream | undefined
    let timer: number | undefined
    let stopped = false
    const canvas = document.createElement('canvas')

    async function tick() {
      const video = videoRef.current
      if (stopped || done.current || !video) return
      if (video.readyState >= 2 && video.videoWidth > 0) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(video, 0, 0)
        handle.current(await decodeQr(ctx.getImageData(0, 0, canvas.width, canvas.height)), false)
      }
      if (!stopped && !done.current) timer = window.setTimeout(() => void tick(), 250)
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        const video = videoRef.current
        if (video) {
          video.srcObject = s
          void video.play().catch(() => {})
        }
        setCamera('on')
        void tick()
      })
      .catch((e: unknown) => setCamera(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'unavailable'))

    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setReading(true)
    try {
      handle.current(await decodeQr(await pixelsFromFile(file)), true)
    } catch {
      setError('Could not read that picture. Use a PNG or JPG image.')
    } finally {
      setReading(false)
    }
  }

  const cameraNote: Record<Exclude<CameraState, 'on'>, string> = {
    starting: 'Starting the camera…',
    unavailable: 'No camera is available here. Upload a picture of the QR code instead.',
    denied: 'Camera access was blocked. Allow it in the browser, or upload a picture of the QR code instead.',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-title"
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="scan-title" className="text-lg font-bold text-ink">Scan a UPI QR code</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close scanner" className="flex size-9 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="relative mt-4 aspect-square overflow-hidden rounded-xl border border-line bg-bg">
          <video ref={videoRef} muted playsInline aria-label="Camera view" className={`size-full object-cover ${camera === 'on' ? '' : 'hidden'}`} />
          {camera === 'on' ? (
            <span aria-hidden className="pointer-events-none absolute inset-[15%] rounded-2xl border-2 border-accent/80" />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
              <Camera className="size-8 text-muted" aria-hidden />
              <p className="text-sm text-muted">{cameraNote[camera]}</p>
            </div>
          )}
        </div>
        {camera === 'on' && <p className="mt-2 text-center text-xs text-muted">Hold the code inside the frame.</p>}

        <div className="mt-4 space-y-3" aria-live="polite">
          {error && <p role="alert" className="rounded-xl border border-bad/40 bg-bad/10 px-3.5 py-2.5 text-sm text-bad-text">{error}</p>}
          <label className="block">
            <span className="sr-only">Upload a picture of a QR code</span>
            <input type="file" accept="image/*" onChange={upload} className="peer sr-only" data-testid="qr-upload" />
            <span className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-raised px-4 py-2.5 text-sm font-semibold text-ink hover:border-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
              <ImageUp className="size-4" aria-hidden /> {reading ? 'Reading picture…' : 'Upload a QR picture'}
            </span>
          </label>
          <Button type="button" variant="ghost" onClick={onClose} className="w-full">Cancel</Button>
        </div>
      </div>
    </div>
  )
}

/** Camera access needs a secure page (https or localhost) and a browser that offers it. */
function hasCamera(): boolean {
  return typeof navigator.mediaDevices?.getUserMedia === 'function'
}
