import { test, expect } from '@playwright/test';
import { authFile } from './global-setup';
import { open } from './helpers';

test('signing out everywhere ends the session on every device', async ({ browser }) => {
  // Two devices signed in to the same account.
  const laptop = await browser.newContext({ storageState: authFile('arjun') });
  const phone = await browser.newContext({ storageState: authFile('arjun') });
  const onLaptop = await laptop.newPage();
  const onPhone = await phone.newPage();
  await open(onPhone);

  await open(onLaptop, '/profile');
  await onLaptop.getByRole('button', { name: 'Sign out everywhere' }).click();
  await onLaptop.getByRole('dialog').getByRole('button', { name: 'Sign out everywhere' }).click();
  await onLaptop.waitForURL('**/login**');
  await expect(onLaptop.getByText('You are signed out on every device.')).toBeVisible();

  // The other device finds out on its next request and returns to sign-in.
  await onPhone.goto('/tasks');
  await onPhone.waitForURL('**/login**');
  await expect(onPhone.getByText('You were signed out. Sign in again to continue.')).toBeVisible();
  expect((await onPhone.request.get('/api/me')).status()).toBe(401);

  await laptop.close();
  await phone.close();
});
