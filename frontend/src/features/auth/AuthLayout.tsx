import type { ReactNode } from 'react'
import { Logo } from '../../components/ui/Logo'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { MeshArt } from './MeshArt'

/** The two-column frame shared by the sign-in and create-account pages. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-surface p-12 lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <div className="relative z-10 max-w-md">
          <h2 className="text-4xl leading-tight font-bold text-ink">
            Payments that travel <span className="text-accent">phone to phone</span>, even without internet.
          </h2>
          <p className="mt-4 text-muted">
            Your payment is encrypted on your phone, hops across nearby devices over Bluetooth, and settles the moment
            any of them finds a signal.
          </p>
        </div>
        <MeshArt className="absolute -right-24 bottom-0 w-[38rem] opacity-80" />
        <p className="relative z-10 text-xs text-muted">A portfolio demo. No real money moves.</p>
      </aside>

      <main className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <span className="lg:invisible">
            <Logo />
          </span>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  )
}
