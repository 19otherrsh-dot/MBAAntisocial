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
/** Razorpay and Cloudinary, pretended. See `packages/core/src/testing/stand-ins.ts`. */
const STAND_INS = PORT + 50;
const standIns = `http://localhost:${STAND_INS}`;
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
  webServer: [
    { command: `npx tsx ../../packages/core/src/testing/run-stand-ins.ts ${STAND_INS}`, port: STAND_INS, reuseExistingServer: false },
    {
      command: `npx next start -p ${PORT}`,
      env: { SUPPORT_EMAIL: 'help@example.com', LANGUAGES: 'en,hi', ANDROID_APPS: 'alumni=com.example.alumni/AB:CD+EF:01', APPLE_APPS: 'alumni=TEAMID1234.com.example.alumni', ALUMNI_APP_URL: baseURL, PAYMENTS_STAND_IN: standIns, FILE_STORE_STAND_IN: standIns, CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'test', CLOUDINARY_API_SECRET: 'test' },
      port: PORT,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
