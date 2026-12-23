import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests against the full running stack (gateway, services, database).
 * Start it first: `docker compose --profile app up -d` from the repo root.
 * BASE_URL picks the gateway: 8088 locally (8080 is taken on this laptop), 8080 in CI.
 */
const baseURL = process.env.BASE_URL ?? 'http://localhost:8088'

export default defineConfig({
  testDir: './e2e',
  // The tests share one bank and one mesh, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /screenshots\.spec\.ts/ },
    // Run on demand only: `npm run screenshots` refreshes the pictures in docs/images.
    { name: 'screenshots', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }, testMatch: /screenshots\.spec\.ts/ },
  ],
})
