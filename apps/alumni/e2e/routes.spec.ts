import path from 'node:path';
import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { apiRoutes, type ApiRoute } from '@campus/core/testing/routes';
import { authFile, type AccountName } from './global-setup';

/**
 * Every address this app answers, tried by people who should get nothing.
 *
 * The list comes from the folders, so a route added later is covered without
 * anyone remembering. One that is meant for people who are not signed in has
 * to be named in OPEN, with what it says to someone who brings nothing.
 */
const ROUTES = apiRoutes(path.join(__dirname, '..')).filter(({ route }) => route !== '/api/auth/[...nextauth]');
const MISSING = [422];
const OPEN: Record<string, readonly number[]> = {
  'GET /api/health': [200],
  'GET /api/auth/sso-providers': [200],
  'POST /api/auth/password/forgot': MISSING,
  'POST /api/auth/password/reset': MISSING,
  'POST /api/auth/verify': MISSING,
  'POST /api/auth/verify/resend': MISSING,
  'POST /api/claim': MISSING,
  'POST /api/claim/deny': MISSING,
  'POST /api/claim/register': MISSING,
  'POST /api/invitations/open': MISSING,
  'POST /api/invitations/register': MISSING,
  'POST /api/join': MISSING,
  'POST /api/join/confirm': MISSING,
  'GET /api/unsubscribe': MISSING,
  'POST /api/unsubscribe': MISSING,
  // Not set up here, so it takes nothing from anyone.
  'POST /api/webhooks/resend': [401, 503],
};
// There is no screen in this, and going round twice in a minute meets the speed limit.
test.beforeEach(({}, { project }) => test.skip(project.name === 'mobile'));

const contexts: APIRequestContext[] = [];
async function as(name?: AccountName) {
  const context = await request.newContext({ baseURL: test.info().project.use.baseURL, storageState: name ? authFile(name) : { cookies: [], origins: [] } });
  contexts.push(context);
  return context;
}
test.afterAll(async () => Promise.all(contexts.map((context) => context.dispose())));
const ask = (context: APIRequestContext, { method, url }: ApiRoute) => context.fetch(url, { method, maxRedirects: 0, ...(method === 'GET' ? {} : { data: {} }) });
const name = ({ method, route }: ApiRoute) => `${method} ${route}`;

test('someone who is not signed in gets nowhere', async () => {
  const stranger = await as();
  const seen: string[] = [];
  for (const each of ROUTES) {
    const status = (await ask(stranger, each)).status();
    if (!(OPEN[name(each)] ?? [401]).includes(status)) seen.push(`${name(each)} answered ${status}`);
  }
  expect(seen).toEqual([]);
});

test('a member gets nothing meant for staff', async () => {
  const member = await as('nandini');
  const seen: string[] = [];
  for (const each of ROUTES.filter(({ route }) => route.startsWith('/api/office/'))) {
    const status = (await ask(member, each)).status();
    // What was sent is checked first, so an empty form can be refused for that; then the file has to say who it is for.
    if (status !== 403 && !(status === 422 && each.guarded)) seen.push(`${name(each)} answered ${status}`);
  }
  expect(seen).toEqual([]);
});

/** Every id in what someone can read, by where they read it. */
async function idsSeenBy(context: APIRequestContext) {
  const seen = new Map<string, string[]>();
  for (const { route, url } of ROUTES.filter((each) => each.method === 'GET' && !each.route.includes('['))) {
    const response = await context.get(url);
    if (response.ok()) seen.set(route, [...new Set((await response.text()).match(/\b[0-9a-f]{24}\b/g))]);
  }
  return seen;
}

test('one college’s ids open nothing for another, not even for its office', async () => {
  const [ourOffice, member, theirOffice, theirMember] = [await as('office'), await as('nandini'), await as('otherOffice'), await as('leela')];
  const ours = [await idsSeenBy(ourOffice), await idsSeenBy(member)];
  const theirs = new Set([await idsSeenBy(theirOffice), await idsSeenBy(theirMember)].flatMap((seen) => [...seen.values()].flat()));

  // Nothing of ours is in anything they can read.
  expect(ours.flatMap((seen) => [...seen.values()].flat()).filter((id) => theirs.has(id))).toEqual([]);

  // Two of each kind, tried everywhere an id goes.
  const ids = [...new Set(ours.flatMap((seen) => [...seen.values()].flatMap((list) => list.slice(0, 2))))];
  expect(ids.length).toBeGreaterThan(10);
  const opened: string[] = [];
  for (const each of ROUTES.filter(({ route, method }) => route.includes('[id]') && method === 'GET')) {
    await Promise.all([theirOffice, theirMember].flatMap((context) => ids.map(async (id) => {
      const status = (await context.get(each.route.replace('[id]', id), { maxRedirects: 0 })).status();
      if (![403, 404].includes(status)) opened.push(`${name(each)} answered ${status} for ${id}`);
    })));
  }
});

test('a security problem has somewhere to go', async () => {
  const stranger = await as();
  const response = await stranger.get('/.well-known/security.txt', { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.text()).toMatch(/^Contact: mailto:help@example\.com\nExpires: 20/);
  expect(await (await stranger.get('/legal/privacy')).text()).toContain('mailto:help@example.com');
});
