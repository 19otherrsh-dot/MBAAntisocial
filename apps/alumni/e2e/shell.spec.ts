import { test, expect } from '@playwright/test';
import { another, fitsTheScreen, signIn } from './support';

/** The alumni app shares accounts with the student app, and lets in only the people it is for. */
test('an alum the college has not confirmed waits outside, and can say who they are', async ({ page }) => {
  await signIn(page, 'kabir@iima.ac.in');
  await expect(page.getByRole('heading', { name: 'Almost there, Kabir' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  for (const path of ['/api/directory', '/api/feed', '/api/chapters', '/api/batch', '/api/office/overview']) expect((await page.request.get(path)).status(), path).toBe(403);
  await page.getByLabel('Year you graduated').fill('2021');
  await page.getByRole('button', { name: /Ask to be confirmed|Update my request/ }).click();
  await expect(page.getByText('Your request is in')).toBeVisible();
  await fitsTheScreen(page);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You graduated. You did not leave.');
  await page.goto('/home');
  await expect(page).toHaveURL(/\/login/);
});

test('a student has nothing to open here', async ({ page }) => {
  await signIn(page, 'sneha@iima.ac.in');
  await expect(page.getByRole('heading', { name: 'Nothing here for you yet' })).toBeVisible();
  // The door is the server's, not the page's.
  expect((await page.request.post('/api/me/college', { data: { membershipId: 'a'.repeat(24) } })).status()).toBe(403);
  expect((await page.request.get('/api/directory')).status()).toBe(403);
});

test('every page fits the screen and has one heading, and the way around works by keyboard', async ({ browser }) => {
  const page = await another(browser, 'nandini');
  for (const path of ['/home', '/directory', '/chapters', '/me']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    await fitsTheScreen(page);
  }
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Office' })).toHaveCount(0);
  await page.goto('/home');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.goto('/office');
  await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
});

test('a phone says whose college it is', async ({ browser }) => {
  const page = await another(browser, 'nandini');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/directory');
  await expect(page.getByRole('banner').getByText('IIM Ahmedabad')).toBeVisible();
});

test('links that are wrong say so', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveCount(0);
  await page.goto('/invite?token=not-a-real-token-at-all');
  await expect(page.getByRole('heading', { name: 'This invitation cannot be used' })).toBeVisible();
  for (const path of ['/claim?token=nonsense', '/claim', '/unsubscribe?token=nonsense']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'This link cannot be used' })).toBeVisible();
  }
  await page.goto('/join/nowhere');
  await expect(page.getByRole('heading', { name: 'Not open for sign-ups' })).toBeVisible();
});

test('it is healthy, installable, and hidden from search engines until launch', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(200);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  const { icons } = await (await request.get('/manifest.webmanifest')).json();
  for (const { src } of icons) expect((await request.get(src)).status()).toBe(200);
  for (const path of ['/legal/privacy', '/legal/terms']) expect((await request.get(path)).status()).toBe(200);
});
