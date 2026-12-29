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
  'POST /api/auth/register': MISSING,
  'POST /api/auth/verify': MISSING,
  'POST /api/auth/verify/resend': MISSING,
  'POST /api/enquiries': MISSING,
  'POST /api/invitations/open': MISSING,
  'POST /api/invitations/register': MISSING,
};
/** Something each would accept, where an empty form is turned away before anyone asks who sent it. */
const ID = 'a'.repeat(24);
const LOOKS = { logoUrl: '', colour: '' };
const FILLED: Record<string, { query?: string; data?: object }> = {
  'PATCH /api/admin/college': { data: LOOKS },
  'POST /api/admin/invitations': { data: { email: 'someone@example.com', role: 'admin' } },
  'DELETE /api/admin/invitations': { query: `?id=${ID}` },
  'GET /api/platform/pilot': { query: `?id=${ID}` },
  'POST /api/platform': {
    data: {
      name: 'Nobody’s College', emailDomains: [], openSignup: false, hosts: [], apps: { student: true, alumni: false }, programmes: [], departments: [], plan: 'pilot', limits: {}, branding: LOOKS,
    },
  },
  'PATCH /api/platform/enquiries': { data: { id: ID, state: 'new' } },
  'DELETE /api/platform/enquiries': { query: `?id=${ID}` },
  'PATCH /api/platform': { data: { id: ID, action: 'retry_job' } },
  'POST /api/teaching': { data: { title: 'A unit' } },
  'POST /api/teaching/[id]': { data: { title: 'A lesson' } },
  'PUT /api/teaching/[id]': { data: { title: 'A unit' } },
  'PATCH /api/teaching/[id]': { data: { live: true } },
  'PUT /api/teaching/[id]/lessons/[key]': { data: { title: 'A lesson', exercises: [] } },
};
const contexts: APIRequestContext[] = [];
async function as(name?: AccountName) {
  const context = await request.newContext({ baseURL: test.info().project.use.baseURL, storageState: name ? authFile(name) : { cookies: [], origins: [] } });
  contexts.push(context);
  return context;
}
test.afterAll(async () => Promise.all(contexts.map((context) => context.dispose())));
const name = ({ method, route }: ApiRoute) => `${method} ${route}`;
const ask = (context: APIRequestContext, each: ApiRoute) => {
  const { query = '', data = {} } = FILLED[name(each)] ?? {};
  return context.fetch(each.url + query, { method: each.method, maxRedirects: 0, ...(each.method === 'GET' ? {} : { data }) });
};

test('someone who is not signed in gets nowhere', async () => {
  const stranger = await as();
  const seen: string[] = [];
  for (const each of ROUTES) {
    const status = (await ask(stranger, each)).status();
    if (!(OPEN[name(each)] ?? [401]).includes(status)) seen.push(`${name(each)} answered ${status}`);
  }
  expect(seen).toEqual([]);
});

test('a student gets nothing meant for staff or the platform team, and an admin nothing meant for the platform team', async () => {
  const [student, admin] = [await as('sneha'), await as('admin')];
  const seen: string[] = [];
  const refused = async (who: string, context: APIRequestContext, where: RegExp) => {
    for (const each of ROUTES.filter(({ route }) => where.test(route))) {
      const status = (await ask(context, each)).status();
      if (status !== 403 && !(status === 422 && each.guarded)) seen.push(`${name(each)} answered ${status} to ${who}`);
    }
  };
  await refused('a student', student, /^\/api\/(admin|platform|teaching|campus\/(report|readiness)|cv\/format|college-plan|payments)\b/);
  await refused('an admin', admin, /^\/api\/platform\b/);
  expect(seen).toEqual([]);
});

test('a security problem has somewhere to go', async () => {
  const stranger = await as();
  const response = await stranger.get('/.well-known/security.txt', { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.text()).toMatch(/^Contact: mailto:help@example\.com\nExpires: 20/);
  expect(await (await stranger.get('/legal/privacy')).text()).toContain('mailto:help@example.com');
});
