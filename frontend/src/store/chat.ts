import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ChatAnswer } from '../lib/types'

export type ChatMessage =
  | { id: string; role: 'user'; text: string; at: string }
  | { id: string; role: 'assistant'; text: string; at: string; reply: ChatAnswer }
  | { id: string; role: 'error'; text: string; at: string }

type NewMessage = { role: 'user'; text: string } | { role: 'assistant'; text: string; reply: ChatAnswer } | { role: 'error'; text: string }

const MAX = 50

interface ChatState {
  /** Conversation per username, so two people sharing a browser never see each other's. */
  threads: Record<string, ChatMessage[]>
  add: (user: string, m: NewMessage) => void
  clear: (user?: string) => void
}

/**
 * The assistant conversation. Survives moving between pages and reloading the
 * tab (sessionStorage), is gone when the tab closes, and is wiped on sign-out.
 */
export const useChat = create<ChatState>()(
  persist(
    (set) => ({
      threads: {},
      add: (user, m) =>
        set((s) => ({
          threads: {
            ...s.threads,
            [user]: [...(s.threads[user] ?? []), { ...m, id: crypto.randomUUID(), at: new Date().toISOString() } as ChatMessage].slice(-MAX),
          },
        })),
      clear: (user) =>
        set((s) => {
          if (!user) return { threads: {} }
          const { [user]: _gone, ...rest } = s.threads
          return { threads: rest }
        }),
    }),
    { name: 'upimesh-chat', storage: createJSONStorage(() => sessionStorage) },
  ),
)
