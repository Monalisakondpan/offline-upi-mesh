export interface SignupForm {
  fullName: string
  username: string
  password: string
  pin: string
}

type Errors = Partial<Record<keyof SignupForm, string>>

/** The password rule, shared with "Change password" on the profile page. */
export const PASSWORD_RULE = 'Use at least 8 characters, with a letter and a number.'

export function passwordOk(pw: string): boolean {
  return pw.length >= 8 && pw.length <= 100 && /[a-z]/i.test(pw) && /\d/.test(pw)
}

/** The same rules the server applies (AuthController.RegisterRequest), checked before sending. */
export function validate(f: SignupForm): Errors {
  const e: Errors = {}
  const name = f.fullName.trim()
  if (name.length < 2 || name.length > 60) e.fullName = 'Enter your name (2 to 60 characters).'
  if (!/^[a-z0-9]{3,20}$/.test(f.username)) e.username = 'Use 3 to 20 lowercase letters or digits.'
  if (!passwordOk(f.password)) e.password = PASSWORD_RULE
  if (!/^\d{4}$/.test(f.pin)) e.pin = 'The UPI PIN is exactly 4 digits.'
  return e
}

/** A rough strength label shown under the password while typing. */
export function strength(pw: string): 'weak' | 'fair' | 'strong' | null {
  if (!pw) return null
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^a-z0-9]/i.test(pw)) score++
  return score <= 1 ? 'weak' : score <= 3 ? 'fair' : 'strong'
}
