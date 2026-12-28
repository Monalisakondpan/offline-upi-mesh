import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Browser, type Page } from '@playwright/test'
import { SESSIONS_FILE, type Who } from './users'

/**
 * Opens a page that is already signed in as `who`: the saved session goes into
 * sessionStorage under the key the app's auth store reads, before the app starts.
 */
export async function signedIn(browser: Browser, who: Who, options: { theme?: 'dark' | 'light' } = {}): Promise<Page> {
  const session = JSON.parse(readFileSync(SESSIONS_FILE, 'utf8'))[who]
  const context = await browser.newContext()
  await context.addInitScript(
    ([s, theme]) => {
      sessionStorage.setItem('upimesh-session', JSON.stringify({ state: { session: s }, version: 0 }))
      if (theme && !localStorage.getItem('upimesh-theme')) {
        localStorage.setItem('upimesh-theme', JSON.stringify({ state: { theme }, version: 0 }))
      }
    },
    [session, options.theme] as const,
  )
  return context.newPage()
}

/** The admin's saved access token, for checking numbers against the API. */
export function adminToken(): string {
  return JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')).admin.token
}

/** Fails on any serious or critical accessibility problem axe finds on the page. */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.help} (${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(' ')})`)).toEqual([])
}

export const test = base
export { expect }
