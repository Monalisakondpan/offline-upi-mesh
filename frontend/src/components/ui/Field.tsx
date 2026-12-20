import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
}

const inputClass =
  'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus:border-accent focus:outline-none'

export function TextField({ label, hint, id, ...rest }: Props) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input id={fieldId} className={inputClass} {...rest} />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  )
}

/** A password (or PIN) input with an eye button that shows or hides what was typed. */
export function SecretField({ label, hint, id, ...rest }: Omit<Props, 'type'>) {
  const auto = useId()
  const fieldId = id ?? auto
  const [shown, setShown] = useState(false)
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input id={fieldId} type={shown ? 'text' : 'password'} className={`${inputClass} pr-11`} {...rest} />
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
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  )
}
