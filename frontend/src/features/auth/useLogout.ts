import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../lib/api'
import { useAuth } from '../../store/auth'
import { useChat } from '../../store/chat'

/** Revoke the token on the server (best effort), then forget it, all cached data and the chat. */
export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // Already expired or offline: signing out locally is still right.
    }
    useAuth.getState().signOut()
    useChat.getState().clear()
    queryClient.clear()
    navigate('/login', { replace: true })
  }, [queryClient, navigate])
}
