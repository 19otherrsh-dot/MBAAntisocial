import { test, expect, type Browser, type Page } from '@playwright/test';
import { authFile } from './global-setup';
import { as, open, setUpTwoStep, waitForApp } from './helpers';

/**
 * Phase 2's promise, from the screen: a new college without touching code, its
 * own look and people, and one person who belongs to two colleges.
 */
test.use({ ...as('devansh'), actionTimeout: 10_000 });

// The database outlives a run, and a college's name and address are its own.
const run = Date.now().toString(36);
const COLLEGE = `Northfield ${run}`;
const HOST = `northfield-${run}.localhost`;

const accent = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());

async function invite(page: Page, email: string, role: string): Promise<string> {
  await page.getByRole('button', { name: `Invite someone to ${COLLEGE}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Role').selectOption(role);
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  const url = await dialog.getByLabel('Invitation link').inputValue();
  await dialog.getByRole('button', { name: 'Done' }).click();
  return url;
}

const visitor = async (browser: Browser, storageState?: string) =>
  (await browser.newContext({ storageState: storageState ?? { cookies: [], origins: [] } })).newPage();

test('a college is added from the screen, and people join it with new and existing accounts', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  await open(page, '/platform');
  await setUpTwoStep(page, '/platform');

  await page.getByRole('button', { name: 'Add a college' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name').fill(COLLEGE);
  await form.getByLabel('Email domains').fill('gmail.com');
  await form.getByLabel('Web address').fill(HOST);
  await form.getByPlaceholder('#7a1f3d').fill('#7a1f3d');
  await form.getByRole('button', { name: 'Create college' }).click();
  await expect(form.getByText('Anyone can get an address there')).toBeVisible();
  await form.getByLabel('Email domains').fill('');
  await form.getByRole('button', { name: 'Create college' }).click();
  const card = page.getByRole('article', { name: COLLEGE });
  await expect(card.getByText('By invitation only')).toBeVisible();
  await expect(card.getByText('0 of 5,000').first()).toBeVisible();

  // Its first admin has no account yet, and makes one from the link.
  const adminLink = await invite(page, `dean-${run}@example.edu`, 'admin');
  const dean = await visitor(browser);
  await dean.goto(adminLink);
  await expect(dean.getByRole('heading', { name: `Join ${COLLEGE}` })).toBeVisible();
  await dean.getByLabel('Full name').fill('Dean Northfield');
  await dean.getByLabel('Password').fill('a long password');
  await dean.getByRole('button', { name: 'Create account and join' }).click();
  await dean.waitForURL('**/home');
  await waitForApp(dean);
  expect(await accent(dean)).toBe('#7a1f3d');
  const network = await dean.request.get(`${baseURL}/api/network`);
  expect(await network.text()).not.toMatch(/@iima\.ac\.in|Sneha Kulkarni|Meera Nair/);

  // The link worked once.
  await dean.goto(adminLink);
  await expect(dean.getByText('expired or was already used')).toBeVisible();

  // Meera is at IIM Ahmedabad already. She joins with that account and moves between the two.
  const link = await invite(page, 'meera@iima.ac.in', 'alumni');
  const meera = await visitor(browser, authFile('meera'));
  await meera.goto(link);
  await meera.getByLabel('Batch').fill('2019-21');
  await meera.getByRole('button', { name: `Join ${COLLEGE}` }).click();
  await meera.waitForURL('**/home');
  await waitForApp(meera);
  const colleges = meera.getByRole('complementary').getByLabel('College');
  await expect(colleges.locator('option:checked')).toHaveText(COLLEGE);
  expect(await accent(meera)).toBe('#7a1f3d');
  expect(await (await meera.request.get(`${baseURL}/api/feed`)).json()).toMatchObject({ posts: [] });

  await colleges.selectOption({ label: 'IIM Ahmedabad' });
  await expect.poll(() => accent(meera).catch(() => '')).not.toBe('#7a1f3d');
  await waitForApp(meera);
  await expect(colleges.locator('option:checked')).toHaveText('IIM Ahmedabad');
  expect((await (await meera.request.get(`${baseURL}/api/feed`)).json()).posts.length).toBeGreaterThan(0);

  // The college's own web address shows its look before anyone signs in.
  const stranger = await visitor(browser);
  await stranger.goto(`${baseURL!.replace('localhost', HOST)}/login`);
  await expect(stranger.getByText(COLLEGE)).toBeVisible();
  expect(await accent(stranger)).toBe('#7a1f3d');

  // Paused, its people cannot get in; someone with another college still can.
  await page.getByRole('button', { name: `Pause ${COLLEGE}` }).click();
  await page.getByRole('dialog').getByLabel('Reason').fill('End-to-end test');
  await page.getByRole('dialog').getByRole('button', { name: 'Pause' }).click();
  await expect(card.getByText('Paused')).toBeVisible();
  await expect.poll(async () => (await dean.request.get(`${baseURL}/api/feed`)).status(), { timeout: 25_000 }).toBe(403);
  expect((await meera.request.get(`${baseURL}/api/feed`)).status()).toBe(200);
  await page.getByRole('button', { name: `Resume ${COLLEGE}` }).click();
  await expect(card.getByText('Open', { exact: true })).toBeVisible();

  await Promise.all([dean, meera, stranger].map((visit) => visit.context().close()));
});
