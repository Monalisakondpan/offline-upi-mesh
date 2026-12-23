import { create } from 'zustand'

export interface Toast {
  id: number
  tone: 'ok' | 'bad' | 'info'
  title: string
  text?: string
  /** Optional link, e.g. to the payment. */
  to?: string
}

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}

let next = 1
const LIFETIME_MS = 7000

/** Short-lived popups. Newest on top, at most 4 at once, each gone after 7 s. */
export const useToasts = create<ToastState>()((set) => ({
  toasts: [],
  push: (t) => {
    const id = next++
    set((s) => ({ toasts: [{ ...t, id }, ...s.toasts].slice(0, 4) }))
    window.setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), LIFETIME_MS)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}))
