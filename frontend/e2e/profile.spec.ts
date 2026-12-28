import { readFileSync } from 'node:fs'
import { request, type Browser } from '@playwright/test'
import { expect, expectAccessible, signedIn, test } from './fixtures'

/** Signs up a fresh user through the API and opens a page signed in as them. */
async function newUser(browser: Browser, baseURL: string) {
  const username = `e2e${Date.now().toString(36)}`
  const ctx = await request.newContext({ baseURL })
  const res = await ctx.post('/api/auth/register', {
    data: { fullName: 'Profile Tester', username, password: 'mesh2026pass', pin: '4321' },
  })
  expect(res.status(), await res.text()).toBe(201)
  const body = await res.json()
  const session = { token: body.accessToken, username, role: body.role, vpa: body.vpa, expiresAt: Date.now() + body.expiresInSeconds * 1000 }
  const context = await browser.newContext({ acceptDownloads: true })
  // Only when the tab has no session yet: the script runs again on every reload,
  // and must not put back a token the app has since replaced.
  await context.addInitScript((s) => {
    if (!sessionStorage.getItem('upimesh-session')) {
      sessionStorage.setItem('upimesh-session', JSON.stringify({ state: { session: s }, version: 0 }))
    }
  }, session)
  return { page: await context.newPage(), username, token: body.accessToken as string }
}

test('pay by scanning a picture of the payee\'s QR code', async ({ browser }) => {
  // Bob shows his QR on Home, asking for ₹2.
  const bob = await signedIn(browser, 'bob')
  await bob.goto('/')
  await bob.getByLabel('Ask for an amount (optional)').fill('2')
  const qr = bob.getByRole('img', { name: /UPI QR code for bob@demo, asking for ₹2.00/ })
  await expect(qr).toBeVisible()
  const picture = await qr.screenshot()

  // Alice uploads that picture in the scanner: the real decoder reads it.
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/pay')
  await alice.getByRole('button', { name: /Scan QR/ }).click()
  const dialog = alice.getByRole('dialog', { name: 'Scan a UPI QR code' })
  await expect(dialog).toBeVisible()
  await expectAccessible(alice)
  await alice.getByTestId('qr-upload').setInputFiles({ name: 'bob-qr.png', mimeType: 'image/png', buffer: picture })

  await expect(dialog).toBeHidden()
  await expect(alice.getByRole('radio', { name: /Bob/ })).toBeChecked()
  await expect(alice.getByLabel('Amount')).toHaveValue('2')
  await expect(alice.getByText(/From the QR code: Bob/)).toBeVisible()
})

test('a payment receipt downloads as a PDF', async ({ browser }) => {
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/history')
  // Any settled payment of Alice's (the payment test makes at least one).
  await alice.getByRole('link', { name: /Settled/ }).first().click()
  await expect(alice.getByRole('heading', { name: 'Details' })).toBeVisible()

  const [download] = await Promise.all([
    alice.waitForEvent('download'),
    alice.getByRole('button', { name: /Download receipt/ }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^upi-receipt-\d+\.pdf$/)
  const pdf = readFileSync(await download.path())
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
})

test('a new user changes their PIN and password from the profile page', async ({ browser, baseURL }) => {
  const { page, token } = await newUser(browser, baseURL!)
  await page.goto('/')
  await page.getByRole('link', { name: /Your profile/ }).click()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await expect(page.getByRole('main').getByText('Profile Tester')).toBeVisible()
  await expectAccessible(page)

  // A wrong current PIN is refused and counted.
  await page.getByLabel('Current UPI PIN', { exact: true }).fill('0000')
  await page.getByLabel('New UPI PIN', { exact: true }).fill('8765')
  await page.getByLabel('Confirm new PIN', { exact: true }).fill('8765')
  await page.getByRole('button', { name: 'Change PIN' }).click()
  await expect(page.getByText(/2 tries left/)).toBeVisible()
  await page.getByLabel('Current UPI PIN', { exact: true }).fill('4321')
  await page.getByRole('button', { name: 'Change PIN' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'UPI PIN changed' })).toBeVisible()

  await page.getByLabel('Current password', { exact: true }).fill('mesh2026pass')
  await page.getByLabel('New password', { exact: true }).fill('newmesh2027')
  await page.getByLabel('Confirm new password', { exact: true }).fill('newmesh2027')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Password changed' })).toBeVisible()

  // This browser stays signed in (new token); the old token no longer works.
  // The details come from the server, so they only show with a valid token.
  await page.reload()
  await expect(page.getByRole('main').getByText('Profile Tester')).toBeVisible()
  await expect(page).toHaveURL(/\/profile$/)
  // Every service checks it: the bank (payment-service) and the mesh (mesh-simulator).
  for (const path of ['/api/me', '/api/mesh/state']) {
    const old = await page.request.get(path, { headers: { Authorization: `Bearer ${token}` } })
    expect(old.status(), path).toBe(401)
  }
})

test('the shared demo accounts cannot change their password or PIN', async ({ browser }) => {
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/profile')
  await expect(alice.getByText(/This is a shared demo account/)).toBeVisible()
  await expect(alice.getByRole('button', { name: 'Change password' })).toBeDisabled()
  await expect(alice.getByRole('button', { name: 'Change PIN' })).toBeDisabled()
})
