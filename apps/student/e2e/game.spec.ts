import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.describe('as a first-year', () => {
  test.use(as('sneha'));

test('ticking off tasks shows XP and, past the daily goal, a celebration', async ({ page }) => {
  await open(page, '/tasks');

  const tick = page.locator('button[aria-label^="Mark"]');
  await expect(tick.first()).toBeVisible();

  await tick.first().click();
  await expect(page.getByText(/^\+\d+ XP$/).first()).toBeVisible();

  // Keep going until the goal is met; the celebration screen appears.
  for (let i = 0; i < 5; i += 1) {
    if (await page.getByRole('button', { name: 'CONTINUE', exact: true }).isVisible().catch(() => false)) break;
    await tick.first().click();
    await page.waitForTimeout(600);
  }
  await expect(page.getByRole('heading', { name: 'Daily goal reached!' })).toBeVisible();
  await page.getByRole('button', { name: 'CONTINUE', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
});

test.describe('as a senior', () => {
  test.use(as('priya'));

test('the Quests page shows level, quests, milestones, and achievements', async ({ page }) => {
  await open(page, '/path');
  await expect(page.getByRole('heading', { name: 'Milestones' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Daily quests' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Achievements' })).toBeVisible();
  await page.getByRole('button', { name: /^See all \d+$/ }).click();
  await expect(page.getByText('Campus legend')).toBeVisible();
});

test('the league shows the table, the rungs and the time left, and is only for those who join', async ({ page }) => {
  await open(page, '/leaderboard');
  const table = page.getByRole('list', { name: /^Back Bench, IIM Ahmedabad$/ });
  await expect(table.getByRole('listitem').first()).toBeVisible();
  expect(await table.getByRole('listitem').count()).toBeGreaterThan(3);
  await expect(page.getByRole('list', { name: 'Rungs of the league' }).getByRole('listitem')).toHaveCount(6);
  await expect(page.getByText(/\d+ (days?|hours?) left/)).toBeVisible();

  // Leaving takes her off it at once, and coming back is one press, with what it means said beforehand.
  await page.request.patch('/api/me', { data: { leaderboardOptIn: false } });
  await page.reload();
  await expect(page.getByText(/shown to people at your college/)).toBeVisible();
  await page.getByRole('button', { name: 'Join the league' }).click();
  await expect(table.getByText('· you')).toBeVisible();
});
});
