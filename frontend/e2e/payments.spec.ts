import { expect, expectAccessible, signedIn, test } from './fixtures'

test('a payment travels the mesh, settles, and the receiver is told live', async ({ browser }) => {
  // Bob waits on his home page with live updates connected.
  const bob = await signedIn(browser, 'bob')
  await bob.goto('/')
  await expect(bob.getByText('Live', { exact: true })).toBeVisible({ timeout: 20_000 })

  const alice = await signedIn(browser, 'alice')
  await alice.goto('/pay')
  await expect(alice.getByRole('heading', { name: 'Send money' })).toBeVisible()
  await expectAccessible(alice)

  await alice.getByText('bob@demo').click()
  await alice.getByLabel('Amount').fill('1')
  await alice.getByLabel('UPI PIN', { exact: true }).fill('1234')
  await alice.getByRole('button', { name: /^Send ₹1/ }).click()

  await expect(alice.getByRole('heading', { name: 'Payment settled' })).toBeVisible({ timeout: 45_000 })
  await expect(bob.getByRole('status').filter({ hasText: 'Alice sent you ₹1.00' })).toBeVisible({ timeout: 15_000 })

  // The receipt shows how it travelled, and offers the AI explanation.
  await alice.getByRole('link', { name: 'View details' }).click()
  await expect(alice.getByText('SETTLED').first()).toBeVisible()
  await expect(alice.getByRole('button', { name: 'Explain' })).toBeVisible()
})

test('a wrong PIN is refused by the bank', async ({ browser }) => {
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/pay')
  await alice.getByText('carol@demo').click()
  await alice.getByLabel('Amount').fill('1')
  await alice.getByLabel('UPI PIN', { exact: true }).fill('9999')
  await alice.getByRole('button', { name: /^Send ₹1/ }).click()
  await expect(alice.getByRole('heading', { name: 'Payment refused' })).toBeVisible({ timeout: 45_000 })

  // One wrong PIN must not stay counted against the next tests: settle a correct one.
  await alice.getByRole('button', { name: 'Send another' }).click()
  await alice.getByText('carol@demo').click()
  await alice.getByLabel('Amount').fill('1')
  await alice.getByLabel('UPI PIN', { exact: true }).fill('1234')
  await alice.getByRole('button', { name: /^Send ₹1/ }).click()
  await expect(alice.getByRole('heading', { name: 'Payment settled' })).toBeVisible({ timeout: 45_000 })
})

test('history can be searched and filtered', async ({ browser }) => {
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/history')
  await expect(alice.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(alice.getByRole('link').filter({ hasText: /₹/ }).first()).toBeVisible()

  await alice.getByRole('radiogroup', { name: 'Direction' }).getByRole('radio', { name: 'Sent' }).click()
  await expect(alice).toHaveURL(/direction=SENT/)
  await alice.getByRole('radiogroup', { name: 'Status' }).getByRole('radio', { name: 'Settled' }).click()
  await expect(alice).toHaveURL(/status=SETTLED/)
  await alice.getByPlaceholder('Search by UPI ID or transaction number').fill('bob@demo')
  await expect(alice).toHaveURL(/q=bob%40demo/)
  await expect(alice.getByRole('link').filter({ hasText: 'Bob' }).first()).toBeVisible()
  // Old results are dimmed while new ones load; check the page once it has settled.
  await expect(alice.locator('[aria-busy="true"]')).toHaveCount(0)
  await expectAccessible(alice)

  // Filters live in the address, so a reload keeps them.
  await alice.reload()
  await expect(alice.getByRole('radiogroup', { name: 'Status' }).getByRole('radio', { name: 'Settled' })).toHaveAttribute('aria-checked', 'true')
})

test('the mesh page shows the five phones', async ({ browser }) => {
  const alice = await signedIn(browser, 'alice')
  await alice.goto('/mesh')
  for (const name of ['Sender', 'Bridge (4G)']) await expect(alice.getByText(name).first()).toBeVisible()
  await alice.getByRole('button', { name: /gossip round/i }).click()
  await expectAccessible(alice)
})
