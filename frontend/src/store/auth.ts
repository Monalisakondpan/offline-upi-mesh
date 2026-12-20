import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { LoginResponse, Role } from '../lib/types'

export interface Session {
  token: string
  username: string
  role: Role
  vpa: string | null
  /** Epoch milliseconds. */
  expiresAt: number
}

interface AuthState {
  session: Session | null
  signIn: (r: LoginResponse, now?: number) => void
  signOut: () => void
}

/**
 * Who is signed in. Kept in sessionStorage: it survives a page reload but not
 * closing the tab, and the token expires on the server after 60 minutes anyway.
 */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      signIn: (r, now = Date.now()) =>
        set({
          session: {
            token: r.accessToken,
            username: r.username,
            role: r.role,
            vpa: r.vpa,
            expiresAt: now + r.expiresInSeconds * 1000,
          },
        }),
      signOut: () => set({ session: null }),
    }),
    { name: 'upimesh-session', storage: createJSONStorage(() => sessionStorage) },
  ),
)

export function isExpired(s: Session | null, now = Date.now()): boolean {
  return !s || s.expiresAt <= now
}

export function homeFor(role: Role): string {
  return role === 'ADMIN' ? '/admin' : '/'
}
