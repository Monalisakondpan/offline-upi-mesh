import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'dark' | 'light'

interface ThemeState {
  theme: Theme
  toggle: () => void
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

/** Dark by default; the choice is remembered (index.html applies it before first paint). */
export const useTheme = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      toggle: () => {
        const next: Theme = get().theme === 'dark' ? 'light' : 'dark'
        apply(next)
        set({ theme: next })
      },
    }),
    {
      name: 'upimesh-theme',
      onRehydrateStorage: () => (state) => state && apply(state.theme),
    },
  ),
)
