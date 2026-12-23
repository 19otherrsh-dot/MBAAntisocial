import { defineConfig, devices } from '@playwright/test';
import { ALUMNI, CALENDARS, STUDENT } from './places';

/**
 * Both apps at once, over one database, with a stand-in for Google Calendar:
 *
 *   npm run build && npm run build:alumni && npm run test:e2e:both
 *
 * For what happens between the two. What happens inside one is tested in that
 * app's own `e2e/`. Seeds the demo campus first, so MONGODB_URI must point at
 * a database it may overwrite.
 */
const shared = {
  STUDENT_APP_URL: STUDENT, ALUMNI_APP_URL: ALUMNI, CALENDAR_SYNC: 'google', CALENDAR_STAND_IN: CALENDARS,
  AUTH_GOOGLE_ID: 'stand-in', AUTH_GOOGLE_SECRET: 'stand-in',
};
const app = (name: 'student' | 'alumni', url: string) => ({
  command: `npx next start -p ${new URL(url).port}`, cwd: `../apps/${name}`, env: { ...shared, AUTH_URL: url, APP_URL: url }, port: Number(new URL(url).port), reuseExistingServer: false, timeout: 120_000,
});
const settings = { screenshot: 'only-on-failure', actionTimeout: 10_000, trace: 'off', timezoneId: 'Asia/Kolkata' } as const;

export default defineConfig({
  testDir: '.',
  outputDir: './test-results',
  globalSetup: './setup.ts',
  // Each kind of device has people of its own, so the two can run together.
  workers: 2,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...settings } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...settings } },
  ],
  webServer: [
    { command: 'npx tsx calendars.ts', cwd: '.', port: Number(new URL(CALENDARS).port), reuseExistingServer: false },
    app('student', STUDENT),
    app('alumni', ALUMNI),
  ],
});
