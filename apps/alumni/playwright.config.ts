import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests of the alumni app, against a production build:
 *
 *   npm run build:alumni && npm run test:e2e:alumni
 *
 * Seeds the demo campus first, so MONGODB_URI must point at a database it may
 * overwrite.
 */
const PORT = Number(process.env.E2E_ALUMNI_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'off', screenshot: 'only-on-failure', actionTimeout: 10_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    env: { ALUMNI_APP_URL: baseURL },
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
