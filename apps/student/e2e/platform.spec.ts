import { test, expect, type Browser, type Page } from '@playwright/test';
import { barriersEverywhere } from '@campus/core/testing/access';
import { authFile } from './global-setup';
import { as, fromMenu, open, setUpTwoStep, waitForApp } from './helpers';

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
  await fromMenu(page, `More for ${COLLEGE}`, 'Invite someone');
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
  // A law college, so there is no field to ask its students about.
  for (const field of await form.getByRole('group', { name: 'Fields of study' }).getByRole('button', { pressed: true }).allTextContents()) {
    if (field !== 'Law') await form.getByRole('button', { name: field, exact: true }).click();
  }
  await expect(form.getByText('New students are not asked for their field.')).toBeVisible();
  await form.getByRole('button', { name: 'Create college' }).click();
  const card = page.getByRole('listitem', { name: COLLEGE });
  await expect(card.getByText(/by invitation.*nobody there yet/)).toBeVisible();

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

  // A student is asked for their course and year, and not for the only field there is.
  const fresher = await visitor(browser);
  await fresher.goto(await invite(page, `fresher-${run}@example.edu`, 'student'));
  await expect(fresher.getByLabel('Course', { exact: true })).toHaveValue(/LLB/);
  await expect(fresher.getByLabel('What do you study?')).toHaveCount(0);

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
  // The shared feed is there, and nothing from the other college she belongs to.
  expect(await (await meera.request.get(`${baseURL}/api/feed?scope=college`)).json()).toMatchObject({ posts: [] });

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

  // It can have a feed of its own while other colleges share one.
  const sharesFeed = async () => (await (await dean.request.get(`${baseURL}/api/feed`)).json()).open;
  expect(await sharesFeed()).toBe(true);
  await page.getByRole('button', { name: `Edit ${COLLEGE}` }).click();
  await page.getByRole('dialog').getByLabel('Student feed').selectOption('college');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(sharesFeed, { timeout: 25_000 }).toBe(false);
  await open(dean, '/feed');
  await dean.getByLabel('Write a post').click();
  // Everyone here studies law, so there is nobody to choose between.
  await expect(dean.getByText(`Only people at ${COLLEGE} can read this.`)).toBeVisible();
  await expect(dean.getByLabel('Who can read it')).toHaveCount(0);
  await expect(dean.getByRole('tablist', { name: 'Whose posts' })).toHaveCount(0);

  // Paused, its people cannot get in; someone with another college still can.
  await fromMenu(page, `More for ${COLLEGE}`, 'Pause');
  await page.getByRole('dialog').getByLabel('Reason').fill('End-to-end test');
  await page.getByRole('dialog').getByRole('button', { name: 'Pause' }).click();
  await expect(card.getByText('Paused')).toBeVisible();
  await expect.poll(async () => (await dean.request.get(`${baseURL}/api/feed`)).status(), { timeout: 25_000 }).toBe(403);
  expect((await meera.request.get(`${baseURL}/api/feed`)).status()).toBe(200);
  await page.getByRole('button', { name: `Resume ${COLLEGE}` }).click();
  await expect(card.getByText('Paused')).toHaveCount(0);
  // What it uses is a press away.
  await card.getByText(/^\d members?$/).click();
  await expect(card.getByText(/^\d of 5,000$/).first()).toBeVisible();

  // A trial, held to what was agreed. Only a college with the alumni app has one.
  await page.getByRole('button', { name: `More for ${COLLEGE}` }).click();
  await expect(page.getByRole('menuitem', { name: 'Invite someone' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Pilot' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await fromMenu(page, 'More for IIM Ahmedabad', 'Pilot');
  const pilot = page.getByRole('dialog');
  await pilot.getByRole('button', { name: 'Start the pilot' }).click();
  await expect(pilot.getByRole('textbox', { name: 'Weeks' })).toHaveAttribute('aria-invalid', 'true');
  await pilot.getByLabel('Weeks').fill('6');
  await pilot.getByLabel('Join, of those with an email').fill('20');
  await pilot.getByLabel('Come back within 30 days').fill('15');
  await pilot.getByLabel('Requests answered in 7 days').fill('50');
  await pilot.getByRole('button', { name: 'Start the pilot' }).click();
  await expect(pilot.getByText('Day 1 of 42.')).toBeVisible();
  await expect(pilot.getByText('The goal is 20%.')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await pilot.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
  await pilot.getByRole('button', { name: 'Change the goals' }).click();
  await pilot.getByRole('button', { name: 'Stop tracking it' }).click();
  await expect(pilot.getByRole('button', { name: 'Start the pilot' })).toBeVisible();

  await Promise.all([dean, meera, stranger].map((visit) => visit.context().close()));
});

test('a college asks for a demo, and the platform team takes it from there', async ({ page, browser }) => {
  const [asker, college] = [await visitor(browser), `Riverside ${run}`];
  await asker.goto('/colleges');
  await asker.getByRole('link', { name: 'Ask for a demo' }).click();
  await asker.getByRole('button', { name: 'Ask for a demo' }).click();
  await expect(asker.getByText('Tell us your name.')).toBeVisible();
  expect(await barriersEverywhere(asker)).toEqual([]);
  await asker.getByLabel('Your name').fill('Asha Rao');
  await asker.getByLabel('College', { exact: true }).fill(college);
  await asker.getByLabel('Work email').fill(` asha@riverside-${run}.example`);
  await asker.getByLabel('Where you work').selectOption('placement');
  await asker.getByLabel('Students', { exact: true }).selectOption('medium');
  await asker.getByLabel(/^Anything we should know/).fill('Two campuses.');
  await asker.getByRole('button', { name: 'Ask for a demo' }).click();
  await expect(asker.getByRole('heading', { name: 'Thank you, Asha' })).toBeVisible();
  await asker.context().close();

  await open(page, '/platform');
  await setUpTwoStep(page, '/platform');
  await page.getByRole('button', { name: 'Enquiries' }).click();
  const line = page.getByRole('listitem', { name: college });
  await expect(line).toContainText('Two campuses.');
  await line.getByRole('button', { name: `Follow up with ${college}` }).click();
  await page.getByRole('dialog').getByLabel(/^Notes/).fill('Call on Monday.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(line).toContainText('Call on Monday.');
  await expect(line).toContainText('Talking');
  await fromMenu(page, `More for ${college}`, 'Set up their college');
  await expect(page.getByRole('dialog', { name: 'Add a college' }).getByLabel('Name', { exact: true })).toHaveValue(college);
});
