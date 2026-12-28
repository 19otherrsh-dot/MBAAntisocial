import { test, expect, request } from '@playwright/test';
import { authFile } from './global-setup';
import { as, fromMenu, open, setUpTwoStep } from './helpers';

test.describe('as an admin', () => {
  test.use(as('admin'));

test('an admin sets up two-step verification, changes a role, and the change appears in the audit log', async ({ page, baseURL }) => {
  const alum = await request.newContext({ baseURL, storageState: authFile('kabir') });
  const postReferral = async () => {
    const data = { title: 'Consulting summer roles', kind: 'alumni_referral', description: 'I can refer two people to my team.' };
    return (await alum.post('/api/jobs', { data })).status();
  };

  await open(page, '/admin');

  // The console is locked until two-step verification is on, then asks once per session.
  await setUpTwoStep(page, '/admin');

  await page.getByLabel('Search people').fill('Tanvi');
  await expect(page.getByRole('list', { name: 'People' }).getByRole('listitem')).toHaveCount(1);
  await fromMenu(page, 'Actions for Tanvi Rao', 'Change role');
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
  // Past that check now, and told where referrals live at a college with an alumni app.
  expect(await postReferral()).toBe(409);
  await alum.dispose();

  await page.getByRole('tab', { name: 'AI usage' }).click();
  await expect(page.getByText('Requests this month')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible();

  await page.getByRole('tab', { name: 'Audit log' }).click();
  const trail = page.getByRole('main');
  await expect(trail.getByText(/Changed a role — Tanvi Rao/).first()).toBeVisible();
  await expect(trail.getByText(/Student → Moderator/).first()).toBeVisible();
  await expect(trail.getByText(/Campus Admin · Turned on two-step verification$/).first()).toBeVisible();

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
