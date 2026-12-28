import { test, expect } from '@playwright/test';
import { as, expectNoHorizontalScroll, open } from './helpers';

test.use(as('meera'));

test('from anywhere, a few letters lead to a page or to what the campus wrote down', async ({ page, isMobile }) => {
  await open(page, '/tasks');
  const box = page.getByRole('combobox', { name: 'Search or jump to' });
  const show = () => (isMobile ? page.getByRole('button', { name: 'Search or jump to' }).click() : page.keyboard.press('Control+k'));

  await show();
  await expect(box).toBeFocused();
  await expectNoHorizontalScroll(page);
  await box.fill('salary');
  await expect(page.getByRole('option').first()).toContainText('Offer intel');
  await box.press('Enter');
  await page.waitForURL('**/offer-intel');

  await show();
  await box.fill('bain');
  await page.getByRole('group', { name: 'Companies' }).getByRole('option', { name: /Bain/ }).click();
  await page.waitForURL('**/companies/bain');

  await show();
  await box.fill('qqqqqq');
  await expect(page.getByText('Nothing called “qqqqqq”')).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveCount(0);
});

test('the menu folds, remembers it, and always shows where someone is', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone has the bar at the bottom instead.');
  await open(page, '/home');
  const menu = page.getByRole('navigation', { name: 'Main' });
  const heading = menu.getByRole('button', { name: 'Prep', exact: true });
  await heading.click();
  await expect(menu.getByRole('link', { name: 'Flashcards' })).toHaveCount(0);
  await page.reload();
  await expect(heading).toHaveAttribute('aria-expanded', 'false');

  // Inside a folded part, that part is open again.
  await open(page, '/cards');
  await expect(menu.getByRole('link', { name: 'Flashcards' })).toHaveAttribute('aria-current', 'page');
  await open(page, '/leaderboard');
  await expect(menu.getByRole('link', { name: 'Standings' })).toBeInViewport();
});

test('what the older pages say and do still holds', async ({ page }) => {
  // Says that a name is kept with a whisper, before anyone writes one.
  await open(page, '/whisper-network');
  await page.getByRole('button', { name: 'Write a review' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('It is kept with the review');
  await page.keyboard.press('Escape');

  await open(page, '/black-book');
  await page.getByRole('button', { name: /^Add a contact|^Add your first contact/ }).first().click();
  const name = `Contact ${Date.now()}`;
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByLabel('Company').fill('Kearney');
  await page.getByRole('dialog').getByLabel('Role').fill('Principal');
  await page.getByRole('dialog').getByRole('button', { name: 'Save contact' }).click();
  await page.getByRole('button', { name: `Edit ${name}` }).click();
  const editing = page.getByRole('dialog', { name: 'Edit contact' });
  const sure = page.getByRole('dialog', { name: `Remove ${name}?` });
  await editing.getByRole('button', { name: 'Remove' }).click();
  // Escape answers the question on top, and leaves what is under it open.
  await page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await expect(editing).toBeVisible();
  await editing.getByRole('button', { name: 'Remove' }).click();
  await sure.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText(name)).toHaveCount(0);
});

test('a search that finds nothing says so, and the box stays put when it is cleared', async ({ page }) => {
  await open(page, '/intel');
  const box = page.getByLabel('Search questions');
  await box.fill('zzqxv');
  await expect(page.getByRole('heading', { name: 'Nothing matches that' })).toBeVisible();
  await expect(page.getByText('The bank is empty')).toHaveCount(0);
  await box.fill('');
  await expect(page.getByRole('heading', { name: 'Nothing matches that' })).toHaveCount(0);
  await expect(box).toBeFocused();
});

test('one course’s reviews can be read on their own', async ({ page }) => {
  await open(page, '/whisper-network');
  const sheet = page.getByRole('list', { name: 'Elective cheat sheet' });
  const read = sheet.getByRole('button', { name: /^Read \d+ reviews of / }).first();
  const course = (await read.getAttribute('aria-label'))!.replace(/^Read \d+ reviews of /, '');
  await read.click();
  await expect(page.getByRole('heading', { name: `About ${course}` })).toBeVisible();
  const reviews = page.getByRole('list', { name: 'Recent whispers' }).getByRole('listitem');
  await expect(reviews.filter({ hasNotText: course })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show everything' }).click();
  await expect(reviews.filter({ hasNotText: course }).first()).toBeVisible();
});
