/** Demo accounts seeded by the backend (see README). One click fills the login form. */
export const DEMO_ACCOUNTS = [
  { username: 'alice', password: 'demo1234', label: 'Alice', note: 'user' },
  { username: 'bob', password: 'demo1234', label: 'Bob', note: 'user' },
  { username: 'admin', password: 'admin1234', label: 'Admin', note: 'operator' },
] as const

export type DemoUsername = (typeof DEMO_ACCOUNTS)[number]['username']
