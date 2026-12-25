import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { authFile, type AccountName } from './global-setup';

/**
 * The campus boundary, tested from outside it.
 *
 * Campus scoping lives in application code — every query filters by the
 * caller's campus — so one missed filter would leak one institute's people to
 * another. This signs in as the only IIM Bangalore account and checks that no
 * IIM Ahmedabad person shows up in anything it can read, and that IIM
 * Ahmedabad's records cannot be reached by id. A new endpoint belongs in
 * READ_ENDPOINTS.
 */

const READ_ENDPOINTS = [
  '/api/me',
  '/api/me/impact',
  '/api/me/export',
  '/api/game',
  '/api/feed',
  '/api/sessions',
  '/api/sessions?view=bookings',
  '/api/sessions?view=hosting',
  '/api/messages',
  '/api/network',
  '/api/notifications',
  '/api/offers',
  '/api/questions',
  '/api/resources',
  '/api/rooms',
  '/api/tasks',
  '/api/whispers',
  '/api/leaderboard',
  '/api/bounties',
  '/api/campus/pulse',
  '/api/comps',
  '/api/jobs',
  '/api/applications',
  '/api/companies',
  '/api/season',
  '/api/season/visits',
  '/api/ai/usage',
  '/api/me/push',
  '/api/mentors',
  '/api/programmes',
  '/api/referrals',
  '/api/referrals/mine',
  '/api/cvs',
  '/api/calendar',
  '/api/cv',
  '/api/practice',
  '/api/cards',
  '/api/cards/study',
];

/** Anything that identifies an IIM Ahmedabad person in a response body. */
const OTHER_CAMPUS = /@iima\.ac\.in|Sneha Kulkarni|Meera Nair|Tanvi Rao|Arjun Bhatia|Devansh Shah|Campus Admin|Kabir Anand|Nandini Rao|Farhan Ali/;

const contexts: APIRequestContext[] = [];
async function as(name: AccountName) {
  const context = await request.newContext({ baseURL: test.info().project.use.baseURL, storageState: authFile(name) });
  contexts.push(context);
  return context;
}
test.afterAll(async () => Promise.all(contexts.map((context) => context.dispose())));

test('another campus sees none of this campus’s people, on any endpoint', async () => {
  const outsider = await as('rohan');
  for (const path of READ_ENDPOINTS) {
    const response = await outsider.get(path);
    expect(response.status(), path).toBe(200);
    const body = await response.text();
    expect(body.match(OTHER_CAMPUS)?.[0] ?? null, `${path} leaked another campus`).toBeNull();
    // Which other colleges someone belongs to is theirs to know. Their own export is the exception.
    if (path !== '/api/me/export') expect(body, `${path} listed someone’s memberships`).not.toContain('"memberships"');
  }
});

test('a post reaches the people its author chose, and opens nothing else of theirs', async () => {
  const [lawyer, engineer, elsewhere] = await Promise.all([as('imran'), as('nikhil'), as('rohan')]);
  const words = `E2E ${test.info().project.name} ${Date.now()}`;
  for (const audience of ['portal', 'campus', 'everyone']) {
    expect((await lawyer.post('/api/feed', { data: { content: `${words} ${audience}`, audience } })).status(), audience).toBe(201);
  }
  const seenBy = async (reader: APIRequestContext) => {
    const { posts } = await (await reader.get('/api/feed?limit=50')).json();
    return posts.map(({ content }: { content: string }) => content).filter((content: string) => content.startsWith(words)).map((content: string) => content.split(' ').at(-1)).sort();
  };
  expect(await seenBy(lawyer)).toEqual(['campus', 'everyone', 'portal']);
  expect(await seenBy(engineer)).toEqual(['campus', 'everyone']);
  expect(await seenBy(elsewhere)).toEqual(['everyone']);
  // Reading a stranger’s post opens nothing else of theirs.
  const { posts } = await (await elsewhere.get('/api/feed?limit=50')).json();
  const post = posts.find(({ content }: { content: string }) => content === `${words} everyone`);
  expect(post.author).toMatchObject({ campus: 'Demo University', course: 'BA LLB' });
  expect(JSON.stringify(post)).not.toMatch(/@demo\.example|"memberships"/);
  expect((await elsewhere.post('/api/messages', { data: { receiverId: post.author._id, content: 'Hi' } })).ok()).toBe(false);
});

test('only the platform team reaches the platform, and only admins their college’s settings', async () => {
  for (const name of ['sneha', 'placements', 'admin'] as const) {
    const context = await as(name);
    expect((await context.get('/api/platform')).status(), name).toBe(403);
    expect((await context.patch('/api/platform', { data: { action: 'retry_job', id: 'a'.repeat(24) } })).status(), name).toBe(403);
  }
  const student = await as('sneha');
  for (const path of ['/api/admin/college', '/api/admin/invitations']) expect((await student.get(path)).status(), path).toBe(403);
});

test('another campus cannot reach this campus’s records by id', async () => {
  const insider = await as('sneha');
  const outsider = await as('rohan');

  // One written for the college. What was written for everyone is another test's business.
  const { posts: all } = await (await insider.get('/api/feed')).json();
  const posts = all.filter(({ audience }: { audience: string }) => audience === 'campus');
  const { slots } = await (await insider.get('/api/sessions')).json();
  const rooms = await (await insider.get('/api/rooms')).json();
  const { resources } = await (await insider.get('/api/resources')).json();
  const { user } = await (await insider.get('/api/me')).json();
  const { mentors } = await (await insider.get('/api/mentors')).json();
  const { openings } = await (await insider.get('/api/referrals')).json();
  const { programmes } = await (await (await as('devansh')).get('/api/programmes')).json();
  const practice = (await (await insider.get('/api/practice')).json()).open[0]._id;
  const { decks, library } = await (await insider.get('/api/cards')).json();
  const card = (await (await insider.get(`/api/cards/decks/${decks[0]._id}`)).json()).cards[0]._id;
  const cvVersion = (await (await insider.get('/api/cv')).json()).versions[0]._id;
  // A CV of their own, so what is refused is the opening and not the file.
  const { cv } = await (await outsider.post('/api/cvs', { multipart: { file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mine') } } })).json();
  const openSlot = slots.find((slot: { status: string }) => slot.status === 'open') ?? slots[0];

  const refused = (status: number) => status === 403 || status === 404;

  const reaction = 'useful';
  const attempts: Array<[string, () => Promise<{ status(): number }>]> = [
    ['react to a post', () => outsider.patch('/api/feed', { data: { action: 'react', postId: posts[0]._id, reaction } })],
    ['comment on a post', () => outsider.patch('/api/feed', { data: { action: 'comment', postId: posts[0]._id, content: 'Hello from elsewhere' } })],
    ['book a slot', () => outsider.patch(`/api/sessions/${openSlot._id}`, { data: { action: 'book' } })],
    ['read a study room', () => outsider.get(`/api/rooms/${rooms[0]._id}/messages`)],
    ['upvote a resource', () => outsider.patch('/api/resources', { data: { action: 'upvote', resourceId: resources[0]._id } })],
    ['download a resource', () => outsider.patch('/api/resources', { data: { action: 'download', resourceId: resources[0]._id } })],
    ['message a person', () => outsider.post('/api/messages', { data: { receiverId: user.id ?? user._id, content: 'Hi' } })],
    ['read a company page', () => outsider.get('/api/companies/bain')],
    ['see a mentor’s times', () => outsider.get(`/api/mentors/${mentors[0]._id}`)],
    ['ask a mentor', () => outsider.post(`/api/mentors/${mentors[0]._id}`, { data: { ask: 'programme', message: 'I would like to be mentored by someone at another college.', goals: ['Get in'], months: 1 } })],
    ['read a mentoring programme', () => outsider.get(`/api/programmes/${programmes[0]._id}`)],
    ['ask for a referral', () => outsider.post('/api/referrals', { data: { opening: openings[0]._id, cv: cv._id, note: 'I would be very good at this job, although I am at another college.' } })],
    ['read someone else’s CV', () => insider.get(`/api/cvs/${cv._id}`)],
    ['look into a group practice', () => outsider.get(`/api/practice/${practice}`)],
    ['join a group practice', () => outsider.patch(`/api/practice/${practice}`, { data: { action: 'join' } })],
    ['open a shared deck', () => outsider.get(`/api/cards/decks/${library[0]._id}`)],
    ['study a shared deck', () => outsider.post(`/api/cards/decks/${library[0]._id}/study`)],
    ['answer a card', () => outsider.post('/api/cards/study', { data: { card, grade: 'good' } })],
    ['print someone’s CV', () => outsider.get(`/api/cv/versions/${cvVersion}/pdf`)],
    ['change someone’s CV', () => outsider.delete(`/api/cv/versions/${cvVersion}`)],
    ['read a conversation', () => outsider.get(`/api/messages?peerId=${user.id ?? user._id}`)],
  ];

  for (const [what, attempt] of attempts) {
    const status = (await attempt()).status();
    expect(refused(status), `${what} returned ${status}`).toBe(true);
  }
});
