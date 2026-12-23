import { defineConfig, devices } from '@playwright/test';
import { generateVAPIDKeys } from 'web-push';

/**
 * End-to-end tests against a production build.
 *
 *   npm run build && npm run test:e2e
 *
 * The suite seeds the demo campus first (`e2e/global-setup.ts`), so it needs
 * MONGODB_URI pointing at a database it may overwrite. It starts the server
 * itself unless one is already running on the port.
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
/** Stands in for PostHog; `e2e/analytics.spec.ts` listens here. */
export const ANALYTICS_PORT = PORT + 1;

/** Optional services switched on for the run, with throwaway keys that reach nothing. */
function optionalServices(): Record<string, string> {
  const vapid = generateVAPIDKeys();
  return {
    GOOGLE_GENERATIVE_AI_API_KEY: 'e2e-placeholder',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'mailto:e2e@example.com',
    POSTHOG_KEY: 'e2e-placeholder',
    POSTHOG_HOST: `http://127.0.0.1:${ANALYTICS_PORT}`,
  };
}

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: 'npm start',
    env: optionalServices(),
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
