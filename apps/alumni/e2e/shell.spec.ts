import { test, expect, type Page } from '@playwright/test';

/** The alumni app shares accounts with the student app, and lets in only the people it is for. */
async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('seedpassword123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/home');
}

test('an alum signs in with their existing account', async ({ page }) => {
  await signIn(page, 'kabir@iima.ac.in');
  await expect(page.getByRole('heading', { name: 'Welcome back, Kabir' })).toBeVisible();
  await expect(page.getByText('IIM Ahmedabad')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You graduated. You did not leave.');
  await page.goto('/home');
  await expect(page).toHaveURL(/\/login/);
});

test('a student has nothing to open here, and a college that has not opened it is closed', async ({ page }) => {
  await signIn(page, 'sneha@iima.ac.in');
  await expect(page.getByRole('heading', { name: 'Nothing here for you yet' })).toBeVisible();
  // The door is the server's, not the page's.
  expect((await page.request.post('/api/me/college', { data: { membershipId: 'a'.repeat(24) } })).status()).toBe(403);
});

test('there is no way to sign up without an invitation', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveCount(0);
  await page.goto('/invite?token=not-a-real-token-at-all');
  await expect(page.getByRole('heading', { name: 'This invitation cannot be used' })).toBeVisible();
});

test('it is healthy, and hidden from search engines until launch', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(200);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});
