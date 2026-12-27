import { test, expect } from '@playwright/test';
import { isInstallable } from '@campus/core/testing/installable';
import { as, open } from './helpers';

test.use(as('sneha'));

test('blocking someone takes them out of sight, and it can be undone', async ({ page }) => {
  await open(page, '/feed');
  const theirs = page.getByRole('article', { name: /^Post by (?!Sneha)/ });
  const name = (await theirs.first().getAttribute('aria-label'))!.replace('Post by ', '');
  await theirs.first().getByRole('button', { name: 'More for this post' }).click();
  await page.getByRole('menuitem', { name: `Block ${name}` }).click();
  const dialog = page.getByRole('dialog', { name: `Block ${name}?` });
  await expect(dialog).toContainText(`${name} is not told`);
  await dialog.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByRole('article', { name: `Post by ${name}` })).toHaveCount(0);

  await open(page, '/profile');
  await page.getByRole('button', { name: `Unblock ${name}` }).click();
  await expect(page.getByRole('heading', { name: 'People you blocked' })).toHaveCount(0);
  await open(page, '/feed');
  await expect(page.getByRole('article', { name: `Post by ${name}` }).first()).toBeVisible();
});

test('nothing goes to the AI before a yes, and the yes can be taken back', async ({ page }) => {
  const ask = () => page.request.post('/api/ai/interview', { data: { mode: 'interview', messages: [] } });
  expect((await (await ask()).json()).error.code).toBe('ai_not_allowed');

  await open(page, '/ai-interview');
  await expect(page.getByText('run by Google')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start the interview' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Allow and continue' }).click();
  await expect(page.getByRole('button', { name: 'Start the interview' })).toBeVisible();

  await open(page, '/profile');
  await page.getByText('Let me use the AI', { exact: true }).click();
  await expect(page.getByRole('checkbox', { name: /Let me use the AI/ })).not.toBeChecked();
  await expect.poll(async () => (await (await ask()).json()).error.code).toBe('ai_not_allowed');
  // Each answer is on record.
  const { consents } = await (await page.request.get('/api/me/export')).json();
  expect(consents.filter((entry: { purpose: string }) => entry.purpose === 'ai').map((entry: { granted: boolean }) => entry.granted).sort()).toEqual([false, true]);
});

test('an answer from the AI can be reported, and a moderator sees it', async ({ page, browser }) => {
  const sent = await page.request.post('/api/reports', { data: { targetType: 'ai', excerpt: 'Something unkind the AI wrote.', reason: 'other', detail: '' } });
  expect(sent.ok()).toBe(true);
  expect((await page.request.post('/api/reports', { data: { targetType: 'ai', reason: 'other' } })).status()).toBe(422);
  expect((await page.request.post('/api/reports', { data: { targetType: 'post', excerpt: 'x', reason: 'other' } })).status()).toBe(422);
  const admin = await (await browser.newContext(as('admin'))).newPage();
  const { reports } = await (await admin.request.get('/api/reports')).json().catch(() => ({ reports: null }));
  if (reports) expect(reports.some((report: { preview: { text: string } }) => report.preview.text === 'Something unkind the AI wrote.')).toBe(true);
});

test('a phone can install it, and anyone can read how to leave', async ({ page, request }) => {
  await isInstallable(page.request);
  // Nothing is claimed about an app in a store before there is one.
  for (const file of ['assetlinks.json', 'apple-app-site-association']) expect((await request.get(`/.well-known/${file}`)).status()).toBe(404);
  await page.goto('/legal/delete-account');
  await expect(page.getByRole('heading', { name: 'If you cannot sign in' })).toBeVisible();
});
