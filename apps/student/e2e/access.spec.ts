import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { appPages, barriers, barriersEverywhere, NARROW, rounds, sticksOut } from '@campus/core/testing/access';
import { silences } from '@campus/core/testing/nothing-comes';
import { PORTAL_IDS } from '@campus/core/portals';
import { authFile, type AccountName } from './global-setup';
import { dismissCelebrations, setUpTwoStep } from './helpers';

/** Every page of the app, looked over for what keeps people with a disability out. */
interface Visit {
  who?: AccountName;
  /** Where to go, when the folder name is not enough. More than one for a page with parts. */
  at?: (page: Page) => Promise<string[]>;
  /** Covered somewhere else, and where. */
  elsewhere?: string;
  /** Why it need not say so when what it asks for does not come. */
  quiet?: string;
}
const read = async (page: Page, url: string) => (await page.request.get(url)).json();
const tabs = (base: string, names: readonly string[]) => async () => names.map((name) => `${base}?tab=${name}`);

/** A unit with one question in it, which stays a draft. */
async function written(page: Page): Promise<{ unit: string; lesson: string }> {
  const { units } = await read(page, '/api/teaching');
  if (units[0]?.lessons[0]) return { unit: units[0]._id, lesson: units[0].lessons[0].key };
  const { id: unit } = await (await page.request.post('/api/teaching', { data: { title: 'A draft' } })).json();
  const { key: lesson } = await (await page.request.post(`/api/teaching/${unit}`, { data: { title: 'A lesson' } })).json();
  await page.request.put(`/api/teaching/${unit}/lessons/${lesson}`, { data: { title: 'A lesson', exercises: [{ kind: 'judge', say: 'This is a statement.', so: true }] } });
  return { unit, lesson };
}

const VISITS: Record<string, Visit> = {
  '/admin': { who: 'admin', at: tabs('/admin', ['people', 'engagement', 'ai', 'comps', 'college', 'plan', 'audit']) },
  '/moderation': { who: 'admin', at: tabs('/moderation', ['queue', 'decided', 'figures']) },
  '/platform': { who: 'devansh', at: async () => ['/platform', '/platform?tab=billing', '/platform?tab=enquiries'] },
  // With the pages that staff have a version of their own of.
  '/campus': { who: 'placements', at: async () => ['/campus', '/home', '/season', '/profile'] },
  '/cards/[id]': { at: async (page) => [`/cards/${(await read(page, '/api/cards')).decks[0]._id}`] },
  '/companies/[key]': { at: async () => ['/companies/bain'] },
  '/cv': { at: async () => ['/cv', '/cv?view=versions'] },
  '/cv/[id]': { at: async (page) => [`/cv/${(await read(page, '/api/cv')).versions[0]._id}`] },
  '/mentors/programmes/[id]': { who: 'devansh', at: async (page) => [`/mentors/programmes/${(await read(page, '/api/programmes')).programmes[0]._id}`] },
  '/practice/[id]': { at: async (page) => { const { open, mine } = await read(page, '/api/practice'); return [...open, ...mine].slice(0, 4).map(({ _id }: { _id: string }) => `/practice/${_id}`); } },
  '/rooms/[id]': { at: async (page) => [`/rooms/${(await read(page, '/api/rooms'))[0]._id}`] },
  '/learn/[id]': { at: async (page) => [`/learn/${(await read(page, '/api/lessons')).next.id}`, '/learn/mistakes'] },
  '/teaching': { who: 'placements' },
  '/teaching/[id]': { who: 'placements', at: async (page) => [`/teaching/${(await written(page)).unit}`] },
  '/teaching/[id]/[lesson]': { who: 'placements', at: async (page) => { const { unit, lesson } = await written(page); return [`/teaching/${unit}/${lesson}`]; } },
  '/learn/try/[id]/[lesson]': { who: 'placements', at: async (page) => { const { unit, lesson } = await written(page); return [`/learn/try/${unit}/${lesson}`]; } },
  '/try/[portal]/[lesson]': { at: async () => ['/try/law/judgments-2'] },
  '/try/[portal]': { at: async () => ['/try/law', '/try/general'] },
  '/for/[portal]': { at: async () => PORTAL_IDS.map((id) => `/for/${id}`) },
  '/ai-interview': { quiet: 'It only suggests companies, and any can be typed.' },
  '/hidden/[id]': { elsewhere: 'staff.spec.ts' },
  '/pay/[id]': { elsewhere: 'billing.spec.ts' },
  '/bills/[id]': { elsewhere: 'billing.spec.ts' },
  '/invoices/[id]': { elsewhere: 'billing.spec.ts' },
};
/** For someone who has not signed in. */
const OUTSIDE = ['/', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/invite', '/offline', '/colleges'];

const PAGES = appPages(path.join(__dirname, '..')).filter((route) => !VISITS[route]?.elsewhere);
const isOutside = (route: string) => OUTSIDE.includes(route) || route.startsWith('/legal/') || route.startsWith('/for/') || route.startsWith('/try/');
const visitorOf = (route: string): AccountName | undefined => (isOutside(route) ? undefined : (VISITS[route]?.who ?? 'sneha'));

for (const { who, routes, label } of rounds(PAGES, visitorOf)) {
  test(`nothing stands in the way: ${label}`, async ({ browser }) => {
    test.setTimeout(200_000);
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block', storageState: who ? authFile(who) : { cookies: [], origins: [] } });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    if (who === 'admin' || who === 'devansh') {
      await page.goto(who === 'admin' ? '/admin' : '/platform');
      await setUpTwoStep(page, who === 'admin' ? '/admin' : '/platform');
    }
    const found: string[] = [];
    const loud: string[] = [];
    for (const route of routes) {
      for (const url of (await VISITS[route]?.at?.(page)) ?? [route]) {
        expect(url, 'no page is left with a gap in its address').not.toContain('[');
        await page.goto(url);
        await expect(page.locator('h1').first()).toBeAttached({ timeout: 15_000 });
        await expect(page.locator('main .skeleton').first()).toBeHidden({ timeout: 15_000 });
        if (who) await dismissCelebrations(page);
        found.push(...(await barriersEverywhere(page)).map((line) => `${url} ${line}`));
        if (!VISITS[route]?.quiet) loud.push(url);
      }
    }
    if (who) found.push(...(await silences(page, loud)));
    await context.close();
    expect(found).toEqual([]);
  });
}

test('a pop-up keeps your place while you type, and gives it back when it closes', async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile('sneha') });
  const page = await context.newPage();

  // One with a field that wants the focus at once, opened and closed without a mouse.
  await page.goto('/cards');
  await dismissCelebrations(page);
  const opener = page.getByRole('button', { name: 'New deck' }).first();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.type('Two words');
  await expect(dialog.getByRole('textbox').first()).toHaveValue('Two words');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  // One whose page draws itself again at every letter.
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Delete account' }).click();
  const field = dialog.getByRole('textbox').first();
  await field.click();
  await page.keyboard.type('Two words');
  await expect(field).toHaveValue('Two words');

  // One taller than the screen: it scrolls, and nothing in it is squeezed flat.
  await page.setViewportSize(NARROW);
  await page.goto('/practice');
  await page.getByRole('button', { name: 'Set one up' }).first().click();
  expect((await dialog.getByRole('tablist').boundingBox())!.height).toBeGreaterThan(24);
  await dialog.getByRole('tab', { name: 'Case practice' }).click();
  await context.close();
});

test('quick find and the menu on a post keep nobody out, and work without a mouse', async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile('sneha'), viewport: NARROW, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/feed');
  await dismissCelebrations(page);

  const find = page.getByRole('button', { name: 'Search or jump to' });
  await find.press('Enter');
  const box = page.getByRole('combobox', { name: 'Search or jump to' });
  await box.fill('season');
  await expect(page.getByRole('option').first()).toContainText('Season');
  expect(await barriers(page)).toEqual([]);
  expect(await sticksOut(page)).toBe(0);
  await box.press('Escape');
  await expect(find).toBeFocused();

  const more = page.getByRole('button', { name: 'More for this post' }).first();
  await more.press('Enter');
  const items = page.getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  expect(await barriers(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(items.first()).toBeHidden();
  await expect(more).toBeFocused();
  await context.close();
});
