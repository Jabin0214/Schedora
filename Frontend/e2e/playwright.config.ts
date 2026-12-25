import { defineConfig, devices } from '@playwright/test';

// Started by scripts/e2e.sh, which provides the server. See docs/DEVELOPMENT.md.
export default defineConfig({
  testDir: '.',
  // Not *.test.ts or *.spec.ts, which Vitest would pick up as well.
  testMatch: '*.e2e.ts',
  outputDir: '../node_modules/.tmp/e2e-results',
  globalSetup: './global-setup.ts',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  expect: { timeout: 10_000 },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.E2E_BASE_URL,
    storageState: 'node_modules/.tmp/e2e-session.json',
    timezoneId: 'Pacific/Auckland',
    locale: 'en-NZ',
    permissions: ['clipboard-read', 'clipboard-write'],
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop' },
    // Reports are written on a phone, so those tests run at phone size too.
    { name: 'phone', grep: /@phone/, use: { ...devices['Pixel 7'] } },
  ],
});
