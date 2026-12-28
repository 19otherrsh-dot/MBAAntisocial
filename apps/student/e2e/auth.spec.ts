import { test, expect } from '@playwright/test';
import { PASSWORD, waitForApp } from './helpers';

test('a new account confirms its year in onboarding, then lands on the path and stays there', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Full name').fill('E2E Student');
  await page.getByLabel('Institute email').fill(`e2e-${Date.now()}@iima.ac.in`);
  await page.getByLabel('Password').fill('a-long-password-1');
  await page.locator('select[name=campus]').selectOption('IIM Ahmedabad');
  // Nothing is guessed: the rest is asked once there is a field to ask about.
  await expect(page.getByLabel('Course', { exact: true })).toBeHidden();
  await page.getByLabel('What do you study?').selectOption({ label: 'Law' });
  await page.getByLabel('Course', { exact: true }).selectOption('BA LLB');
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.waitForURL('**/onboarding');
  // What was picked at sign-up is there to be confirmed.
  await expect(page.getByLabel('What do you study?')).toHaveValue('law');
  await expect(page.getByRole('heading', { name: 'Will you host?' })).toBeHidden();
  await page.getByLabel('Year', { exact: true }).selectOption('4');
  // Being far enough along offers hosting straight away.
  await expect(page.getByRole('heading', { name: 'Will you host?' })).toBeVisible();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.waitForURL('**/home');
  await expect(page.getByRole('link', { name: 'The parts of a case, next' })).toBeVisible();

  // Someone who can host is asked to first, and each thing ticks itself when it is done.
  await page.getByRole('link', { name: 'Start here: 4 things to do first' }).click();
  const start = page.getByRole('region', { name: 'Start here' });
  await expect(start.getByRole('listitem')).toHaveCount(4);
  await expect(start.getByText('0 of 4 done')).toBeVisible();
  await expect(start.getByRole('link', { name: 'Publish a slot' })).toBeVisible();
  await page.request.post('/api/feed', { data: { content: 'Hello from a new arrival.', category: 'ask' } });
  await page.reload();
  await expect(start.getByText('1 of 4 done')).toBeVisible();
  await expect(start.getByRole('link', { name: 'Write a post' })).toBeHidden();

  // The words are a lawyer’s from the first page on.
  await page.goto('/companies');
  await expect(page.getByRole('heading', { name: 'Firms and chambers' }).last()).toBeVisible();

  await page.goto('/feed');
  await expect(page).toHaveURL(/\/feed$/);
});

test('a wrong password gets one message that does not reveal whether the account exists', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@iima.ac.in');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That email and password combination did not work.')).toBeVisible();
});

test('signing in through the form, then signing out, closes the app again', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('priya@iima.ac.in');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/home');
  await waitForApp(page);
  for (let i = 0; i < 3; i += 1) {
    const next = page.getByRole('button', { name: 'CONTINUE', exact: true });
    if (await next.isVisible().catch(() => false)) await next.click();
  }
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login**');
  await page.goto('/home');
  await expect(page).toHaveURL(/\/login/);
});
