import { test, expect } from '@playwright/test';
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
