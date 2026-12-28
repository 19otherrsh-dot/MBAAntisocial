import { test, expect } from '@playwright/test';
import { as, open, expectNoHorizontalScroll } from './helpers';

test.use(as('meera'));

test('every section is reachable on a phone, and nothing scrolls sideways', async ({ page }) => {
  await open(page);
  // The path, once it is here: it is the widest thing in the app.
  await expect(page.getByRole('link', { name: /, next$/ })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.getByRole('button', { name: 'More' }).click();
  const sheet = page.getByRole('dialog', { name: 'All sections' });
  await expect(sheet).toBeVisible();
  for (const href of ['/intel', '/messages', '/rooms', '/resources', '/whisper-network', '/leaderboard', '/profile']) {
    await expect(sheet.locator(`a[href="${href}"]`)).toBeVisible();
  }

  await sheet.locator('a[href="/messages"]').click();
  await page.waitForURL('**/messages');
  await expectNoHorizontalScroll(page);

  for (const path of ['/today', '/path', '/pipeline', '/sessions', '/feed', '/season', '/companies', '/companies/bain', '/cv', '/cv?view=versions', '/practice', '/cards', '/cards/study']) {
    await page.goto(path);
    await expectNoHorizontalScroll(page);
  }
});

test('the pages for people who have not joined fit a phone', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  for (const path of ['/', '/colleges', '/for/law', '/try/law']) {
    await page.goto(path);
    await expectNoHorizontalScroll(page);
  }
  await context.close();
});
