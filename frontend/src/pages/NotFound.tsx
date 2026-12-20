import { Link } from 'react-router'

export function NotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="font-display text-6xl font-bold text-accent">404</p>
      <h1 className="mt-3 text-2xl font-bold text-ink">This page took a wrong hop</h1>
      <p className="mt-2 text-sm text-muted">The address does not match any page.</p>
      <Link to="/" className="mt-6 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover">
        Go home
      </Link>
    </div>
  )
}
