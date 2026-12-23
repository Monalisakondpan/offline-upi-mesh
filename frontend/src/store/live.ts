import { create } from 'zustand'

export type LiveStatus = 'connecting' | 'live' | 'offline'

/** State of the WebSocket connection, for the indicator in the top bar. */
export const useLive = create<{ status: LiveStatus; set: (s: LiveStatus) => void }>()((set) => ({
  status: 'offline',
  set: (status) => set({ status }),
}))
