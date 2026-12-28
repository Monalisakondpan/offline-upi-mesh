import { LogOut } from 'lucide-react'
import { Suspense } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useLogout } from '../../features/auth/useLogout'
import { LiveIndicator } from '../../features/live/LiveIndicator'
import { LiveUpdates } from '../../features/live/LiveUpdates'
import { initials } from '../../lib/format'
import { useAuth } from '../../store/auth'
import { Logo } from '../ui/Logo'
import { ThemeToggle } from '../ui/ThemeToggle'
import { Spinner } from '../ui/States'
import { Toaster } from '../ui/Toaster'
import { NAV } from './nav'

/**
 * The frame around every signed-in page: a sidebar on wide screens, a bottom tab
 * bar on phones, and a top bar with the theme switch, who is signed in and sign out.
 */
export function AppShell() {
  const session = useAuth((s) => s.session)!
  const logout = useLogout()
  const items = NAV[session.role]

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <LiveUpdates />
      <Toaster />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 md:flex">
        <div className="px-2 py-1">
          <Logo />
        </div>
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-raised text-ink' : 'text-muted hover:bg-raised/60 hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`size-5 ${isActive ? 'text-accent' : ''}`} aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto px-2 text-xs text-muted">Portfolio demo · no real money</p>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur sm:px-8">
          <span className="md:hidden">
            <Logo />
          </span>
          <span className="hidden text-sm text-muted md:block">
            {session.role === 'ADMIN' ? 'Operator console' : 'Offline payments over a Bluetooth mesh'}
          </span>
          <div className="flex items-center gap-1">
            <LiveIndicator />
            <ThemeToggle />
            <Link to="/profile" className="ml-1 flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-raised" title="Your profile">
              <span className="sr-only">Your profile: </span>
              <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent">
                {initials(session.username)}
              </span>
              <span className="hidden flex-col leading-tight sm:flex">
                <span className="text-sm font-semibold text-ink capitalize">{session.username}</span>
                <span className="text-xs text-muted">{session.vpa ?? 'Administrator'}</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={logout}
              className="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-5" aria-hidden />
            </button>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8">
          <Suspense fallback={<Spinner label="Loading page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-surface md:hidden" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-medium ${isActive ? 'text-accent' : 'text-muted'}`
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
