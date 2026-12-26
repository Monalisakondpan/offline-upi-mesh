import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  /** A validation message; when set, the input is marked invalid and screen readers read it. */
  error?: string
}

const inputClass =
  'w-full rounded-xl border bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus:outline-none'

function borderFor(error?: string) {
  return error ? 'border-bad-text focus:border-bad-text' : 'border-line focus:border-accent'
}

function describedBy(id: string, hint?: string, error?: string) {
  // An error replaces the hint, so only one note is shown and read out.
  if (error) return `${id}-error`
  return hint ? `${id}-hint` : undefined
}

function Notes({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-bad-text">
          {error}
        </p>
      )}
    </>
  )
}

export function TextField({ label, hint, error, id, ...rest }: Props) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={fieldId}
        className={`${inputClass} ${borderFor(error)}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        {...rest}
      />
      <Notes id={fieldId} hint={hint} error={error} />
    </div>
  )
}

/** A password (or PIN) input with an eye button that shows or hides what was typed. */
export function SecretField({ label, hint, error, id, ...rest }: Omit<Props, 'type'>) {
  const auto = useId()
  const fieldId = id ?? auto
  const [shown, setShown] = useState(false)
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          type={shown ? 'text' : 'password'}
          className={`${inputClass} ${borderFor(error)} pr-11`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, hint, error)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted hover:text-ink"
        >
          {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
      <Notes id={fieldId} hint={hint} error={error} />
    </div>
  )
}
