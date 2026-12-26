import { expect, signedIn, test } from './fixtures'

// Refreshes the pictures in docs/images used by the README: `npm run screenshots`.
const shot = (name: string) => `../docs/images/${name}.png`

test('login', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.screenshot({ path: shot('login') })
})

test('send money', async ({ browser }) => {
  const page = await signedIn(browser, 'alice')
  await page.goto('/pay')
  await page.getByText('bob@demo').click()
  await page.getByLabel('Amount').fill('250')
  await page.getByLabel('UPI PIN', { exact: true }).fill('1234')
  await page.getByRole('button', { name: /^Send ₹250/ }).click()
  await expect(page.getByRole('heading', { name: 'Payment settled' })).toBeVisible({ timeout: 45_000 })
  await page.screenshot({ path: shot('send') })
})

test('home and history', async ({ browser }) => {
  const page = await signedIn(browser, 'alice')
  await page.goto('/')
  await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: shot('home') })
  await page.goto('/history?direction=SENT')
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await page.getByRole('link').filter({ hasText: /₹/ }).first().waitFor()
  await page.screenshot({ path: shot('history') })
})

test('light theme', async ({ browser }) => {
  const page = await signedIn(browser, 'alice', { theme: 'light' })
  await page.goto('/mesh')
  await expect(page.getByText('Bridge (4G)').first()).toBeVisible()
  await page.waitForTimeout(800)
  await page.screenshot({ path: shot('mesh-light') })
})

test('admin', async ({ browser }) => {
  const page = await signedIn(browser, 'admin')
  await page.goto('/admin')
  await expect(page.getByText('Money in the system')).toBeVisible()
  await page.locator('.recharts-surface').first().waitFor()
  await page.waitForTimeout(1200)
  await page.screenshot({ path: shot('admin-overview') })
  await page.goto('/admin/pipeline')
  await page.locator('.recharts-surface').first().waitFor()
  await page.waitForTimeout(5000)
  await page.screenshot({ path: shot('admin-pipeline') })
})

// A short screen recording for the top of the README. The video is turned into
// docs/images/demo.gif afterwards (see "Screenshots and demo" in frontend/README.md).
test('demo recording', async ({ browser }) => {
  test.setTimeout(120_000)
  const size = { width: 1280, height: 800 }
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: 'test-results/demo', size } })
  const page = await context.newPage()
  const pause = (ms: number) => page.waitForTimeout(ms)

  await page.goto('/login')
  await pause(1200)
  await page.getByRole('button', { name: /Alice/ }).click()
  await pause(700)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 20_000 })
  await pause(1500)

  await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Send' }).click()
  await pause(900)
  await page.getByText('bob@demo').click()
  await pause(500)
  await page.getByRole('button', { name: '₹500', exact: true }).click()
  await pause(500)
  await page.getByLabel('UPI PIN', { exact: true }).pressSequentially('1234', { delay: 150 })
  await pause(600)
  await page.getByRole('button', { name: /^Send ₹500/ }).click()
  await expect(page.getByRole('heading', { name: 'Payment settled' })).toBeVisible({ timeout: 45_000 })
  await pause(2500)

  await page.getByRole('link', { name: 'View details' }).click()
  await pause(2500)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: /Admin/ }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.mouse.move(8, 790)   // out of the way, so no chart tooltip opens
  await page.locator('.recharts-surface').first().waitFor()
  await pause(3000)

  const video = page.video()!
  await context.close()
  await video.saveAs('test-results/demo/demo.webm')
})
