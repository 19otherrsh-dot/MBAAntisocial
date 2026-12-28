import { test, expect } from '@playwright/test';
import { authFile } from './global-setup';
import { dismissCelebrations, fromMenu, open, setUpTwoStep } from './helpers';

/** Each field's own app: what someone sees follows from what they study. */

test('a field’s public page leads to a sign-up that already knows the field', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Fields' }).getByRole('link', { name: 'Law' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Moots');
  await page.getByRole('link', { name: 'Join your campus' }).click();
  await expect(page.getByLabel('What do you study?')).toHaveValue('law');
  // A field nobody has made is a page that is not there.
  expect((await page.goto('/for/astrology'))!.status()).toBe(404);
  expect((await page.goto('/for/constructor'))!.status()).toBe(404);
});

test('an engineer gets an engineer’s lists from the first draw', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: authFile('nikhil') })).newPage();
  await page.request.put('/api/me/ai', { data: { allowed: true } });
  await open(page, '/ai-interview');
  await expect(page.getByLabel('Role track').locator('option:checked')).toHaveText('Software');
  await open(page, '/cards');
  await expect(page.getByText('Code: how long will it take?')).toBeVisible();
  await expect(page.getByText('Law: reading and arguing')).toHaveCount(0);
  // What the field is about comes before what it only touches.
  const offers = await page.getByRole('main').innerText();
  expect(offers.indexOf('Code: how long will it take?')).toBeLessThan(offers.indexOf('Consulting: the toolkit'));
  await open(page, '/resources');
  await expect(page.getByText('Data structures: every tree on two pages')).toBeVisible();
  await expect(page.getByText('Contract law: the cases you will be asked about')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Every field' }).click();
  await expect(page.getByText('Contract law: the cases you will be asked about')).toBeVisible();
  await page.context().close();
});

test('a law senior is offered a lawyer’s sessions, and publishes what they saw', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: authFile('imran') })).newPage();
  await open(page, '/sessions');
  await page.getByRole('button', { name: 'Publish a slot' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Session type').locator('option:checked')).toHaveText('Moot round');
  const sent = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/sessions'));
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  expect((await sent).postDataJSON().sessionType).toBe('moot');
  await dismissCelebrations(page);
  await page.context().close();
});

test('an admin puts right a wrong course, and the log says so', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: authFile('admin') })).newPage();
  await open(page, '/admin');
  await setUpTwoStep(page, '/admin');
  await page.getByLabel('Search people').fill('classmate12@');
  await expect(page.getByRole('list', { name: 'People' }).getByRole('listitem')).toHaveCount(1);
  await fromMenu(page, 'Actions for Lavanya Krishnan', 'Correct their course');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('What do you study?').selectOption('engineering');
  await dialog.getByLabel('Course', { exact: true }).selectOption('B.Tech');
  await dialog.getByLabel('Year', { exact: true }).selectOption('3');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('B.Tech, third year')).toBeVisible();
  await open(page, '/admin?tab=audit');
  await expect(page.getByText('MBA, second year → B.Tech, third year').first()).toBeVisible();
  await page.context().close();
});
