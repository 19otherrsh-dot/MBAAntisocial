import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.describe('as a student', () => {
  test.use(as('sneha'));

  test('the home page counts down, and Today says what to do', async ({ page }) => {
    await open(page);
    await page.getByRole('link', { name: '12 days to Summer placements' }).click();
    await page.waitForURL('**/today#season');
    const panel = page.getByRole('region', { name: 'Season', exact: true });
    await expect(panel.getByText('12 days to Summer placements')).toBeVisible();
    await expect(panel.getByRole('listitem').first()).toBeVisible();
    expect(await panel.getByRole('listitem').count()).toBeLessThanOrEqual(4);

    await panel.getByRole('link', { name: /this week/ }).click();
    await page.waitForURL('**/season');
    await expect(page.getByRole('region', { name: 'Company visits' }).getByText('Kearney')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add a visit' })).toHaveCount(0);
  });

  test('a student cannot publish to the calendar', async ({ page }) => {
    await open(page);
    const visit = { company: 'Fake Co', kind: 'talk', startsAt: new Date(Date.now() + 86_400_000).toISOString() };
    expect((await page.request.post('/api/season/visits', { data: visit })).status()).toBe(403);
    const season = { name: 'Fake', startsAt: visit.startsAt, endsAt: visit.startsAt };
    expect((await page.request.post('/api/season', { data: { season } })).status()).toBe(403);
  });
});

test.describe('as the placement office', () => {
  test.use(as('placements'));

  test('staff add a visit, then cancel it', async ({ page }) => {
    await open(page, '/season');
    await page.getByRole('button', { name: 'Add a visit' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Company').fill('Asian Paints');
    const when = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
    await dialog.getByLabel('Starts').fill(`${when}T11:00`);
    await dialog.getByLabel('Where').fill('Hall 7');
    await dialog.getByRole('button', { name: 'Add visit' }).click();

    const list = page.getByRole('region', { name: 'Company visits' });
    await expect(list.getByText('Asian Paints')).toBeVisible();
    await list.getByRole('button', { name: 'Edit Asian Paints visit' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel this visit' }).click();
    await expect(list.getByText('Cancelled')).toBeVisible();
    await expect(list.getByRole('button', { name: 'Edit Asian Paints visit' })).toHaveCount(0);
  });
});
