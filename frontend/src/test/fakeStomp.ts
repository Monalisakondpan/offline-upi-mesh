/**
 * Stands in for @stomp/stompjs in tests (see setup.ts): no network. Tests read
 * FakeClient.instances to see what was connected and call emit() to push a message.
 */
type Handler = (msg: { body: string }) => void

export class FakeClient {
  static instances: FakeClient[] = []
  active = false
  subscriptions = new Map<string, Handler>()
  onConnect: () => void = () => {}
  onWebSocketClose: () => void = () => {}
  onStompError: (f: { headers: Record<string, string> }) => void = () => {}

  config: { brokerURL: string; connectHeaders: Record<string, string> }

  constructor(config: { brokerURL: string; connectHeaders: Record<string, string> }) {
    this.config = config
    FakeClient.instances.push(this)
  }

  activate() {
    this.active = true
  }

  async deactivate() {
    this.active = false
  }

  subscribe(destination: string, handler: Handler) {
    this.subscriptions.set(destination, handler)
    return { unsubscribe: () => this.subscriptions.delete(destination) }
  }

  /** Pretend the server accepted the CONNECT frame. */
  connect() {
    this.onConnect()
  }

  emit(destination: string, payload: unknown) {
    this.subscriptions.get(destination)?.({ body: JSON.stringify(payload) })
  }

  static latest() {
    return FakeClient.instances.at(-1)!
  }
}
