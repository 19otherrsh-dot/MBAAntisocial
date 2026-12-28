import { test, expect } from '@playwright/test';
import { tooHeavy } from '@campus/core/testing/weight';
import { wholeReads } from '@campus/core/testing/whole-reads';
import { as } from './helpers';
import { READ_ENDPOINTS } from './reads';

test.use(as('sneha'));
// The database is asked, not the screen, so one size is enough.
test.beforeEach(({}, { project }) => test.skip(project.name === 'mobile'));

const ASKED_FOR = [
  '/api/feed?scope=college', '/api/feed?scope=portal&category=ask', '/api/questions?search=market', '/api/questions?company=Bain', '/api/resources?mine=false&sort=downloads',
  '/api/resources?search=notes', '/api/leaderboard?track=week', '/api/leaderboard?track=points&scope=global', '/api/jobs?kind=club_role', '/api/comps?saved=true', '/api/applications?stage=open',
];

test('nothing a student reads goes through a whole collection', async ({ request }) => {
  test.setTimeout(60_000);
  const slow = await wholeReads(process.env.MONGODB_URI!, async () => {
    for (const path of [...READ_ENDPOINTS, ...ASKED_FOR]) expect((await request.get(path)).status(), path).toBe(200);
  });
  expect(slow, 'Each of these needs an index that starts with what it filters by').toEqual([]);
});

test('no page is a long wait on a slow phone', async ({ browser }) => {
  test.setTimeout(60_000);
  // What the service worker keeps would be counted at its full size, and not as it was sent.
  const page = await (await browser.newContext({ ...as('sneha'), serviceWorkers: 'block' })).newPage();
  const heavy: string[] = [];
  // The heaviest page there is, the ones opened most, and one with prices, whose sign once cost 131 KB.
  for (const path of ['/cv', '/home', '/feed', '/offer-intel']) {
    await page.goto(path);
    heavy.push(...(await tooHeavy(page)));
  }
  expect(heavy).toEqual([]);
});
