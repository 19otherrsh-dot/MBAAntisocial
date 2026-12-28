import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.use(as('meera'));

test('a dropped connection is said, blocks nothing, and mends itself', async ({ page, context }) => {
  test.setTimeout(60_000);
  await open(page, '/feed');
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  const strip = page.getByText('No connection. This catches up when you are back.');
  const firstPost = page.getByRole('article').first();
  await expect(firstPost).toBeVisible();

  await context.setOffline(true);
  await expect(strip).toBeVisible();
  // What was there stays, and asking for more says why it did not come.
  await page.getByRole('tab', { name: 'My college' }).click();
  const problem = page.getByText('We could not reach the server. Check your connection and try again.');
  await expect(problem).toBeVisible();
  await expect(page.getByText('Nothing here yet')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Everyone' }).click();
  await expect(firstPost).toBeVisible();
  await page.getByRole('tab', { name: 'My college' }).click();

  await context.setOffline(false);
  await expect(strip).toBeHidden();
  await expect(problem).toBeHidden();
  await expect(firstPost).toBeVisible();

  // A page asked for with no connection opens at its own address once there is one.
  await context.setOffline(true);
  await page.goto('/tasks');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'Tasks' }).last()).toBeVisible();
  await expect(page).toHaveURL(/\/tasks$/);
});
