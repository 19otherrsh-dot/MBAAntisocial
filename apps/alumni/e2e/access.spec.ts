import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { appPages, barriersEverywhere, rounds } from '@campus/core/testing/access';
import { silences } from '@campus/core/testing/nothing-comes';
import { authFile, type AccountName } from './global-setup';

/** Every page of the app, looked over for what keeps people with a disability out. */
interface Visit {
  who?: AccountName;
  /** Where to go, when the folder name is not enough. */
  at?: (page: Page) => Promise<string[]>;
  /** Parts of the page behind its tabs. */
  tabs?: readonly string[];
  /** Covered somewhere else, and where. */
  elsewhere?: string;
  /** Why it need not say so when what it asks for does not come. */
  quiet?: string;
}
const read = async (page: Page, url: string) => (await page.request.get(url)).json();

const VISITS: Record<string, Visit> = {
  '/chapters/[id]': { at: async (page) => [`/chapters/${(await read(page, '/api/chapters')).chapters[0].id}`] },
  '/events/[id]': { at: async (page) => [`/events/${(await read(page, '/api/events')).events[0].id}`] },
  '/giving/[id]': { at: async (page) => [`/giving/${(await read(page, '/api/giving')).appeals[0].id}`] },
  '/people/[id]': { at: async (page) => [`/people/${(await read(page, '/api/directory')).people[0].id}`] },
  '/help/programmes/[id]': { at: async (page) => [`/help/programmes/${(await read(page, '/api/programmes')).programmes[0]._id}`] },
  '/events/[id]/ticket': { who: 'lakshmi', at: async (page) => [`/events/${(await read(page, '/api/events?when=mine')).events[0].id}/ticket`] },
  '/organise': { who: 'office' },
  '/organise/new': { who: 'office' },
  '/organise/[id]': { who: 'office', at: async (page) => [`/organise/${(await read(page, '/api/organise/events')).events[0].id}`] },
  '/door/[id]': { quiet: 'It says so in its own words, and carries on from the list on the phone.', who: 'office', at: async (page) => [`/door/${(await read(page, '/api/organise/events')).events[0].id}`] },
  '/office/giving': { who: 'office', tabs: ['Appeals', 'Gifts', 'Promises', 'Tax statement', 'Set-up'] },
  '/office/payments': { who: 'office', tabs: ['Payments', 'Check and export', 'Setup'] },
  '/office/plan': { elsewhere: 'the student app’s access.spec.ts, as Admin, Plan' },
  '/sample-receipt': { who: 'office' },
  '/invoices/[id]': { who: 'office', at: async (page) => [`/invoices/${(await read(page, '/api/office/giving/gifts')).gifts[0].papers[0].id}`] },
  '/bills/[id]': { elsewhere: 'the student app’s billing.spec.ts' },
  '/hidden/[id]': { elsewhere: 'safety.spec.ts, and looked over in the student app’s staff.spec.ts' },
  '/pay/[id]': { elsewhere: 'giving.spec.ts' },
  '/join/[slug]': { at: async () => ['/join/iim-ahmedabad'] },
  '/verify/[code]': { at: async () => ['/verify/nothing'] },
};
const OUTSIDE = ['/', '/claim', '/login', '/forgot-password', '/reset-password', '/verify-email', '/invite', '/unsubscribe', '/join/[slug]', '/verify/[code]'];

const PAGES = appPages(path.join(__dirname, '..')).filter((route) => !VISITS[route]?.elsewhere);
const isOutside = (route: string) => OUTSIDE.includes(route) || route.startsWith('/legal/');
const visitorOf = (route: string): AccountName | undefined => (isOutside(route) ? undefined : (VISITS[route]?.who ?? (route.startsWith('/office') ? 'office' : 'nandini')));

for (const { who, routes, label } of rounds(PAGES, visitorOf)) {
  test(`nothing stands in the way: ${label}`, async ({ browser }, { project }) => {
    // It looks at narrow screens by itself, so once is enough.
    test.skip(project.name === 'mobile');
    test.setTimeout(200_000);
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block', storageState: who ? authFile(who) : { cookies: [], origins: [] } });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const settled = async () => {
      await expect(page.locator('h1').first()).toBeAttached({ timeout: 15_000 });
      await expect(page.locator('.skeleton').first()).toBeHidden({ timeout: 15_000 });
    };
    const found: string[] = [];
    const loud: string[] = [];
    for (const route of routes) {
      for (const url of (await VISITS[route]?.at?.(page)) ?? [route]) {
        expect(url, 'no page is left with a gap in its address').not.toContain('[');
        if (!VISITS[route]?.quiet) loud.push(url);
        await page.goto(url);
        await settled();
        for (const tab of VISITS[route]?.tabs ?? ['']) {
          if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
          await settled();
          found.push(...(await barriersEverywhere(page)).map((line) => `${url} ${tab} ${line}`));
        }
      }
    }
    if (who) found.push(...(await silences(page, loud)));
    await context.close();
    expect(found).toEqual([]);
  });
}
