import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { useAuth } from '../../store/auth'
import { directory, page } from '../../test/fixtures'
import { mockFetch, renderAt, signInAs } from '../../test/utils'
import { decodeQr } from './decode'

vi.mock('./decode', () => ({
  decodeQr: vi.fn(),
  pixelsFromFile: vi.fn(async () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
}))

const me = { username: 'alice', role: 'USER', vpa: 'alice@demo', account: { vpa: 'alice@demo', holderName: 'Alice Sharma', balance: 1000, pinLocked: false, pinFailedAttempts: 0 } }

function routes() {
  return mockFetch({
    'GET /api/me': [200, me],
    'GET /api/directory': [200, directory],
    'GET /api/transactions/search': [200, page([])],
  })
}

async function scanPicture(text: string | null) {
  vi.mocked(decodeQr).mockResolvedValue(text)
  await userEvent.click(await screen.findByRole('button', { name: /Scan QR/ }))
  const dialog = await screen.findByRole('dialog', { name: 'Scan a UPI QR code' })
  await userEvent.upload(screen.getByTestId('qr-upload'), new File(['x'], 'qr.png', { type: 'image/png' }))
  return dialog
}

describe('receive with a QR code', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => useAuth.getState().signOut())

  it('shows my UPI QR on Home, and can ask for an amount', async () => {
    routes()
    renderAt(<App />, '/')
    const qr = await screen.findByRole('img', { name: 'UPI QR code for alice@demo' })
    expect(qr).toHaveAttribute('data-qr-value', 'upi://pay?pa=alice%40demo&pn=Alice%20Sharma&cu=INR')
    await userEvent.type(screen.getByLabelText('Ask for an amount (optional)'), '250')
    expect(screen.getByRole('img', { name: /asking for ₹250.00/ })).toHaveAttribute('data-qr-value', expect.stringContaining('am=250.00'))
    expect(screen.getByRole('button', { name: /Download QR/ })).toBeInTheDocument()
  })

  it('does not put a bad amount in the code', async () => {
    routes()
    renderAt(<App />, '/')
    await userEvent.type(await screen.findByLabelText('Ask for an amount (optional)'), '1.234')
    expect(screen.getByText('Enter an amount like 250 or 99.50.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'UPI QR code for alice@demo' })).not.toHaveAttribute('data-qr-value', expect.stringContaining('am='))
  })
})

describe('pay by scanning a QR code', () => {
  beforeEach(() => signInAs('USER'))
  afterEach(() => useAuth.getState().signOut())

  it('fills in the payee and amount from the code', async () => {
    routes()
    renderAt(<App />, '/pay')
    await scanPicture('upi://pay?pa=bob@demo&pn=Bob&am=200.00&cu=INR')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('radio', { name: /Bob/ })).toBeChecked()
    expect(screen.getByLabelText('Amount')).toHaveValue('200')
    expect(screen.getByText(/From the QR code: Bob, ₹200.00/)).toBeInTheDocument()
  })

  it('explains a code that is not a UPI payment, and keeps the scanner open', async () => {
    routes()
    renderAt(<App />, '/pay')
    await scanPicture('https://example.com/menu')
    expect(await screen.findByRole('alert')).toHaveTextContent('That QR code is not a UPI payment code.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('says so when a picture has no QR code in it', async () => {
    routes()
    renderAt(<App />, '/pay')
    await scanPicture(null)
    expect(await screen.findByRole('alert')).toHaveTextContent('No QR code found in that picture')
  })

  it('refuses my own code and unknown UPI IDs', async () => {
    routes()
    renderAt(<App />, '/pay')
    await scanPicture('upi://pay?pa=alice@demo&cu=INR')
    expect(await screen.findByText(/That is your own QR code/)).toBeInTheDocument()
    await scanPicture('upi://pay?pa=stranger@okbank&cu=INR')
    expect(await screen.findByText('No account with the UPI ID stranger@okbank in this demo bank.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Bob/ })).not.toBeChecked()
  })

  it('offers the picture upload when there is no camera, and closes with Escape', async () => {
    routes()
    renderAt(<App />, '/pay')
    await userEvent.click(await screen.findByRole('button', { name: /Scan QR/ }))
    expect(screen.getByText(/No camera is available here/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close scanner' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  describe('with a camera', () => {
    let stop: ReturnType<typeof vi.fn>

    function fakeCamera(result: () => Promise<unknown>) {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(result) } })
    }

    beforeEach(() => {
      stop = vi.fn()
      // jsdom videos never load: pretend a frame is ready to read.
      vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
      vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(320)
      vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(240)
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: vi.fn(),
        getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
      } as unknown as CanvasRenderingContext2D)
    })
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'mediaDevices')
    })

    it('reads the code from the live camera and turns the camera off', async () => {
      fakeCamera(async () => ({ getTracks: () => [{ stop }] }))
      vi.mocked(decodeQr).mockResolvedValueOnce(null).mockResolvedValue('upi://pay?pa=carol@demo&pn=Carol&cu=INR')
      routes()
      renderAt(<App />, '/pay')
      await userEvent.click(await screen.findByRole('button', { name: /Scan QR/ }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 3000 })
      expect(screen.getByRole('radio', { name: /Carol/ })).toBeChecked()
      expect(stop).toHaveBeenCalled()
    })

    it('explains a blocked camera', async () => {
      fakeCamera(async () => { throw new DOMException('no', 'NotAllowedError') })
      routes()
      renderAt(<App />, '/pay')
      await userEvent.click(await screen.findByRole('button', { name: /Scan QR/ }))
      expect(await screen.findByText(/Camera access was blocked/)).toBeInTheDocument()
    })
  })
})
