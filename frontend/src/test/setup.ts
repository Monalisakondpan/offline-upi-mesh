import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { useToasts } from '../store/toasts'
import { FakeClient } from './fakeStomp'

// No real WebSocket in tests.
vi.mock('@stomp/stompjs', () => ({ Client: FakeClient }))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  FakeClient.instances = []
  useToasts.setState({ toasts: [] })
})
