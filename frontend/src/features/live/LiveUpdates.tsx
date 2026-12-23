import { Client } from '@stomp/stompjs'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { directoryQuery } from '../../lib/queries'
import type { PaymentEvent } from '../../lib/types'
import { useAuth } from '../../store/auth'
import { useLive } from '../../store/live'
import { useToasts } from '../../store/toasts'
import { describe, wsUrl } from './describe'

/**
 * Keeps a STOMP-over-WebSocket connection to the notification service while
 * signed in. A user hears about their own payments, an admin about all of them.
 * Each event refreshes the cached balance and lists and shows a popup.
 * Reconnects by itself (every 3 s) if the connection drops.
 */
export function LiveUpdates() {
  const session = useAuth((s) => s.session)
  const queryClient = useQueryClient()
  const setStatus = useLive((s) => s.set)
  const push = useToasts((s) => s.push)
  const names = useQuery(directoryQuery).data
  const namesRef = useRef(names)
  useEffect(() => {
    namesRef.current = names
  }, [names])

  const token = session?.token
  const role = session?.role
  const vpa = session?.vpa ?? null

  useEffect(() => {
    if (!token) return
    const client = new Client({
      brokerURL: wsUrl(),
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 3000,
      heartbeatIncoming: 10_000,
      heartbeatOutgoing: 10_000,
    })
    client.onConnect = () => {
      setStatus('live')
      client.subscribe(role === 'ADMIN' ? '/topic/ledger' : '/user/queue/payments', (msg) => {
        const event = JSON.parse(msg.body) as PaymentEvent
        void queryClient.invalidateQueries({ queryKey: ['me'] })
        void queryClient.invalidateQueries({ queryKey: ['transactions'] })
        if (role === 'ADMIN') void queryClient.invalidateQueries({ queryKey: ['admin'] })
        push(describe(event, role === 'ADMIN' ? null : vpa, namesRef.current))
      })
    }
    client.onWebSocketClose = () => setStatus(client.active ? 'connecting' : 'offline')
    client.onStompError = () => setStatus('offline')
    setStatus('connecting')
    client.activate()
    return () => {
      void client.deactivate()
      setStatus('offline')
    }
  }, [token, role, vpa, queryClient, setStatus, push])

  return null
}
