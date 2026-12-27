import { test, expect } from '@playwright/test';
import { wholeReads } from '@campus/core/testing/whole-reads';
import { another, as } from './support';

test.use(as('nandini'));
// The database is asked, not the screen, so one size is enough.
test.beforeEach(({}, { project }) => test.skip(project.name === 'mobile'));

const MEMBER = [
  '/api/batch', '/api/chapters', '/api/directory', '/api/directory?q=rao', '/api/directory/options', '/api/events', '/api/events?when=past', '/api/feed', '/api/gifts', '/api/giving',
  '/api/me/export', '/api/me/profile', '/api/membership', '/api/notifications', '/api/offer', '/api/openings', '/api/programmes', '/api/sessions', '/api/payments',
];
const OFFICE = [
  '/api/office/audit', '/api/office/emails', '/api/office/giving', '/api/office/giving/gifts', '/api/office/giving/pledges', '/api/office/imports', '/api/office/insights', '/api/office/members',
  '/api/office/openings', '/api/office/overview', '/api/office/payments', '/api/office/people?q=rao', '/api/office/plans', '/api/office/posts', '/api/office/records', '/api/office/records?q=rao',
  '/api/office/requests', '/api/office/segments', '/api/organise/events', '/api/organise/options',
];

test('nothing alumni or their office read goes through a whole collection', async ({ request, browser }) => {
  test.setTimeout(60_000);
  const office = (await another(browser, 'office')).request;
  const slow = await wholeReads(process.env.MONGODB_URI!, async () => {
    for (const path of MEMBER) expect((await request.get(path)).status(), path).toBe(200);
    for (const path of OFFICE) expect((await office.get(path)).status(), path).toBe(200);
  });
  expect(slow, 'Each of these needs an index that starts with what it filters by').toEqual([]);
});
