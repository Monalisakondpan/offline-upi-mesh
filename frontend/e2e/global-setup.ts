import { mkdir, writeFile } from 'node:fs/promises'
import { request, type FullConfig } from '@playwright/test'
import { SESSIONS_FILE, USERS, type Who } from './users'

/**
 * Logs every test user in once through the API and saves their sessions.
 * The login endpoint allows 5 attempts a minute per address, so the tests reuse
 * these instead of filling in the form each time (one test still does that).
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!
  const ctx = await request.newContext({ baseURL })
  const sessions: Record<string, unknown> = {}
  for (const who of Object.keys(USERS) as Who[]) {
    const { username, password } = USERS[who]
    let res = await ctx.post('/api/auth/login', { data: { username, password } })
    if (res.status() === 429) {
      // A previous run used up this minute's logins: wait once and try again.
      await new Promise((r) => setTimeout(r, 61_000))
      res = await ctx.post('/api/auth/login', { data: { username, password } })
    }
    if (!res.ok()) throw new Error(`Login as ${username} failed: ${res.status()} ${await res.text()}`)
    const body = await res.json()
    sessions[who] = {
      token: body.accessToken,
      username: body.username,
      role: body.role,
      vpa: body.vpa,
      expiresAt: Date.now() + body.expiresInSeconds * 1000,
    }
  }
  await ctx.dispose()
  await mkdir('e2e/.auth', { recursive: true })
  await writeFile(SESSIONS_FILE, JSON.stringify(sessions))
}
