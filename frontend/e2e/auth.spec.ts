import { expect, expectAccessible, signedIn, test } from './fixtures'

test('the login page signs a user in and out', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expectAccessible(page)

  // The eye button shows and hides the password.
  await page.getByLabel('Username').fill('alice')
  const password = page.getByLabel('Password', { exact: true })
  await password.fill('demo1234')
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: /show password/i }).click()
  await expect(password).toHaveAttribute('type', 'text')

  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /, Alice/ })).toBeVisible()
  await expect(page.getByText('alice@demo').first()).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
  // The session is gone: going back to a page asks to sign in again.
  await page.goto('/history')
  await expect(page).toHaveURL(/\/login/)
})

test('a new user signs up, lands on Home with demo money, and can sign in again', async ({ page }) => {
  // A fresh username every run: the database keeps accounts between runs.
  const username = `e2e${Date.now().toString(36)}`
  const password = 'mesh2026pass'

  await page.goto('/login')
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/\/signup/)
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('The UPI PIN is exactly 4 digits.')).toBeVisible()
  await expectAccessible(page)

  // A username that already exists is refused by the server.
  await page.getByLabel('Full name').fill('Test Person')
  await page.getByLabel('Username').fill('alice')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('UPI PIN', { exact: true }).fill('4321')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('That username is taken. Try another.')).toBeVisible()

  await page.getByLabel('Username').fill(username)
  await expect(page.getByText(`Your UPI ID will be ${username}@demo`)).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: /, Test/ })).toBeVisible()
  await expect(page.getByTestId('balance')).toHaveText('₹5,000.00')
  await expect(page.getByText(`${username}@demo`).first()).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('balance')).toHaveText('₹5,000.00')
})

test('each role only reaches its own pages', async ({ browser }) => {
  const user = await signedIn(browser, 'alice')
  await user.goto('/admin/accounts')
  await expect(user).toHaveURL(/\/$/)
  await expect(user.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Accounts' })).toHaveCount(0)

  const admin = await signedIn(browser, 'admin')
  await admin.goto('/pay')
  await expect(admin).toHaveURL(/\/admin$/)
  await expect(admin.getByRole('heading', { name: 'Overview' })).toBeVisible()
})

test('the theme switch is remembered after a reload', async ({ browser }) => {
  const page = await signedIn(browser, 'alice')
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expectAccessible(page)
})
