import { test, expect } from '@playwright/test';
import { as, fromMenu, open } from './helpers';

test.use(as('sneha'));

test('a split fills, lets the two talk, can be left, and is called off', async ({ page, browser }, { project }) => {
  const title = `Cab to the airport, ${project.name} ${Date.now()}`;
  await open(page, '/syndicate');
  await page.getByRole('button', { name: 'Propose a split' }).first().click();
  const form = page.getByRole('dialog', { name: 'Propose a split' });
  await form.getByLabel('What are you splitting?').fill(title);
  await form.getByLabel('Total cost (₹)').fill('900');
  await form.getByLabel('People, with you').selectOption('2');
  await form.getByRole('button', { name: 'Propose', exact: true }).click();
  const mine = page.getByRole('article').filter({ hasText: title });
  await expect(mine.getByText('You are in')).toBeVisible();

  const theirs = await browser.newContext(as('meera'));
  const friend = await theirs.newPage();
  await open(friend, '/syndicate');
  const card = friend.getByRole('article').filter({ hasText: title });
  await card.getByRole('button', { name: 'Take a place' }).click();
  await expect(card.getByText('Everyone found')).toBeVisible();

  await page.reload();
  await fromMenu(page, `More for ${title}`, /^Message /);
  await expect(page).toHaveURL(/\/messages\?peer=/);
  await expect(page.getByText('You are splitting something')).toBeVisible();

  await fromMenu(friend, `More for ${title}`, 'Give up my place');
  await friend.getByRole('button', { name: 'Give it up' }).click();
  await expect(card.getByRole('button', { name: 'Take a place' })).toBeVisible();
  await theirs.close();

  await open(page, '/syndicate');
  await fromMenu(page, `More for ${title}`, 'Call it off');
  await page.getByRole('button', { name: 'Call it off' }).click();
  await expect(mine).toHaveCount(0);
});
