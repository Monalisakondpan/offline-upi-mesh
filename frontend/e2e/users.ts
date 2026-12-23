export const USERS = {
  alice: { username: 'alice', password: 'demo1234' },
  bob: { username: 'bob', password: 'demo1234' },
  admin: { username: 'admin', password: 'admin1234' },
} as const

export type Who = keyof typeof USERS

export const SESSIONS_FILE = 'e2e/.auth/sessions.json'
