import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { useToasts } from '../store/toasts'
import { FakeClient } from './fakeStomp'

// Admin pages are lazy-loaded; their first import in a test run can take a moment.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no layout: give charts a size so Recharts renders.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver

// No real WebSocket in tests.
vi.mock('@stomp/stompjs', () => ({ Client: FakeClient }))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  FakeClient.instances = []
  useToasts.setState({ toasts: [] })
})
