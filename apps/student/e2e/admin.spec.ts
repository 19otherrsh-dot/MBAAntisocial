import { test, expect, request } from '@playwright/test';
import { authFile } from './global-setup';
import { as, open, totpNow } from './helpers';

test.describe('as an admin', () => {
  test.use(as('admin'));

test('an admin sets up two-step verification, changes a role, and the change appears in the audit log', async ({ page, baseURL }) => {
  const alum = await request.newContext({ baseURL, storageState: authFile('kabir') });
  const postReferral = async () => {
    const data = { title: 'Consulting summer roles', kind: 'alumni_referral', description: 'I can refer two people to my team.' };
    return (await alum.post('/api/jobs', { data })).status();
  };

  await open(page, '/admin');

  // The console is locked until two-step verification is on.
  await expect(page.getByRole('heading', { name: 'Turn on two-step verification' })).toBeVisible();
  await page.getByRole('button', { name: 'Set it up' }).click();
  await page.waitForURL('**/profile#security');
  await page.getByRole('button', { name: 'Set up two-step verification' }).click();
  await page.getByRole('button', { name: 'Show my code' }).click();
  const key = (await page.getByLabel('Setup key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Six-digit code').fill(totpNow(key));
  await page.getByRole('button', { name: 'Turn on' }).click();
  const items = page.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem');
  await expect(items).toHaveCount(10);
  const codes = await items.allTextContents();
  await page.getByRole('button', { name: 'I’ve saved them' }).click();

  // Then each session confirms once. The app code was just used, so a recovery code stands in.
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Confirm it’s you' })).toBeVisible();
  await page.getByLabel('Code from your app, or a recovery code').fill(codes[0]);
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByLabel('Search people').fill('Tanvi');
  await page.getByRole('button', { name: 'Role for Tanvi Rao' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Role', { exact: true }).selectOption('moderator');
  await dialog.getByLabel('Note for the record').fill('Runs the consult club');
  await page.getByRole('button', { name: 'Save role' }).click();
  await expect(page.getByText('Role updated')).toBeVisible();

  // Someone who only ticked "alumni" at sign-up cannot offer referrals until an admin vouches for them.
  expect(await postReferral()).toBe(403);
  await page.getByLabel('Search people').fill('');
  await page.getByRole('tab', { name: 'Unconfirmed alumni' }).click();
  await page.getByRole('button', { name: 'Confirm Kabir Anand as an alum' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Alum confirmed')).toBeVisible();
  await expect(page.getByText('Nobody matches')).toBeVisible();
  expect(await postReferral()).toBe(201);
  await alum.dispose();

  await page.getByRole('tab', { name: 'AI usage' }).click();
  await expect(page.getByText('Requests this month')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible();

  await page.getByRole('tab', { name: 'Audit log' }).click();
  const trail = page.getByRole('main');
  await expect(trail.getByText(/Changed a role — Tanvi Rao/).first()).toBeVisible();
  await expect(trail.getByText(/Student → Moderator/).first()).toBeVisible();
  await expect(trail.getByText(/Turned on two-step verification — /).first()).toBeVisible();

  await page.getByRole('tab', { name: 'Engagement' }).click();
  await expect(page.getByRole('heading', { name: 'People active each week' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What people use' })).toBeVisible();
});

});

test.describe('as a student', () => {
  test.use(as('sneha'));

test('a student cannot reach the admin console or its API', async ({ page }) => {
  await open(page, '/admin');
  await expect(page.getByText('Admins only')).toBeVisible();
  const response = await page.request.get('/api/admin/users');
  expect(response.status()).toBe(403);
});
});
