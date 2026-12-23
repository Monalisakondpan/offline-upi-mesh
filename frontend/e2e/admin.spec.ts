import { expect, expectAccessible, signedIn, test } from './fixtures'

test('the admin overview shows totals and the activity chart', async ({ browser }) => {
  const admin = await signedIn(browser, 'admin')
  await admin.goto('/admin')
  await expect(admin.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(admin.getByText('Money in the system')).toBeVisible()
  await expect(admin.getByText('₹9,000').first()).toBeVisible()
  await admin.getByRole('button', { name: /show as table/i }).click()
  await expect(admin.getByRole('table').first()).toBeVisible()
  await expectAccessible(admin)
})

test('the ledger check finds every balance correct', async ({ browser }) => {
  const admin = await signedIn(browser, 'admin')
  await admin.goto('/admin/accounts')
  await expect(admin.getByRole('heading', { name: 'Accounts' })).toBeVisible()
  await expect(admin.getByText('alice@demo').first()).toBeVisible()
  await admin.getByRole('button', { name: 'Run check' }).click()
  await expect(admin.getByText(/^All \d+ accounts match the ledger$/)).toBeVisible()
  await expectAccessible(admin)
})

test('the pipeline page shows the queue', async ({ browser }) => {
  const admin = await signedIn(browser, 'admin')
  await admin.goto('/admin/pipeline')
  await expect(admin.getByRole('heading', { name: 'Pipeline' })).toBeVisible()
  await expectAccessible(admin)
})
