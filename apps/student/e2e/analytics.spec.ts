import { createServer, type Server } from 'node:http';
import { test, expect } from '@playwright/test';
import { ANALYTICS_PORT } from '../playwright.config';
import { as, open } from './helpers';

test.use(as('priya'));

/** Stands in for the analytics provider and keeps what it was sent. */
const received: Array<{ event: string; properties: Record<string, unknown> }> = [];
let provider: Server;
test.beforeAll(async () => {
  provider = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      received.push(JSON.parse(body));
      response.end('{}');
    });
  });
  await new Promise<void>((resolve) => provider.listen(ANALYTICS_PORT, '127.0.0.1', resolve));
});
test.afterAll(() => new Promise((resolve) => provider.close(resolve)));

const screens = () => received.filter((entry) => entry.event === 'screen_viewed').map((entry) => entry.properties.screen);

test('usage is counted without saying who or what, and stops when switched off', async ({ page }) => {
  await open(page, '/companies/bain');
  await expect.poll(screens).toContain('company');
  const sent = JSON.stringify(received).toLowerCase();
  for (const secret of ['priya', '@iima', 'bain']) expect(sent).not.toContain(secret);

  await page.goto('/profile');
  const choice = page.getByLabel('Count my usage');
  await expect(choice).toBeChecked();
  await expect.poll(screens).toContain('profile');
  const saved = page.waitForResponse((response) => response.url().endsWith('/api/me') && response.request().method() === 'PATCH');
  await page.getByText('Count my usage').click();
  expect((await saved).ok()).toBe(true);
  const before = received.length;
  await page.goto('/season');
  await expect(page.getByRole('heading', { name: 'Placement season' }).last()).toBeVisible();
  // Even a client that reports anyway is ignored by the server.
  await page.request.post('/api/analytics', { data: { screen: 'season' } });
  await page.waitForTimeout(1000);
  expect(received.length).toBe(before);
});
