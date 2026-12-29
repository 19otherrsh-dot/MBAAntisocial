/** The demo college: that it is worth looking at, that building it again puts it back, and that it never meets anyone real. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { build, remove } from '../../../../scripts/demo/build';
import { signInsAt } from '../../../../scripts/demo/accounts';
import { BY_PERSON, clearDemo, LEFT_ALONE } from '../../../../scripts/demo/clear';
import { DEMO, idOf } from '../../../../scripts/demo/made-up';
import { FARAH, NIKHIL, STAFF } from '../../../../scripts/demo/people';
import { everyModel } from '../../../../scripts/models';

const load = async () => {
  // Every model has to be here before the test database gets its unique indexes.
  const models = await everyModel();
  return {
    models,
    User: (await import('@campus/core/models/User')).default,
    Institute: (await import('@campus/core/models/Institute')).default,
    Post: (await import('@campus/core/models/Post')).default,
    Room: (await import('@campus/core/models/StudyRoom')).default,
    Comp: (await import('@campus/core/models/CaseComp')).default,
    Slot: (await import('@campus/core/models/InterviewSlot')).default,
    Ledger: (await import('@campus/core/models/LedgerEntry')).default,
    institutes: (await import('@campus/core/institutes/directory')).institutes,
    demo: await import('@campus/core/institutes/demo'),
    reach: await import('@campus/core/feed/reach'),
    rooms: await import('@/lib/rooms'),
    game: await import('@/lib/gamification'),
    batch: await import('@/lib/batch'),
    report: await import('@/lib/report'),
    readiness: await import('@/lib/readiness/report'),
    engagement: await import('@/lib/admin/engagement'),
    lessons: await import('@campus/core/lessons/report'),
    league: await import('@campus/core/league/tables'),
    billing: { ...(await import('@campus/core/billing/state')), ...(await import('@campus/core/billing/platform')) },
    PlatformBilling: (await import('@campus/core/models/Billing')),
  };
};
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('demo', async () => { lib = await load(); });

const REAL = 'Real College';
let seq = 0;
async function real(campus = REAL, more: object = {}) {
  seq += 1;
  return lib.User.create({ name: `Someone Real ${seq}`, email: `someone${seq}@real.edu`, campus, batch: '2025-27', year: 1, years: 2, role: 'student', leaderboardOptIn: true, karma: 10, ...more });
}
const PASSWORD = 'a password of some length';

it('every kind of record that names a person is either cleared from the demo or knowingly left', () => {
  const missed = lib.models.filter((model) => {
    let named = false;
    model.schema.eachPath((_, type) => {
      const { ref, type: of } = type.options as { ref?: string; type?: Array<{ ref?: string }> };
      if (ref === 'User' || (Array.isArray(of) && of[0]?.ref === 'User')) named = true;
    });
    return named && !model.schema.path('campus') && !BY_PERSON[model.modelName] && !LEFT_ALONE.has(model.modelName);
  });
  assert.deepEqual(missed.map(({ modelName }) => modelName), []);
});

it('it is kept apart from before the first person is in it', async () => {
  const seen: Array<boolean | undefined> = [];
  const watch = lib.Post.collection.insertOne.bind(lib.Post.collection);
  lib.Post.collection.insertOne = (async (...args: Parameters<typeof watch>) => {
    seen.push((await lib.Institute.findOne({ key: DEMO }).lean())?.demo);
    return watch(...args);
  }) as typeof watch;
  try { await build(PASSWORD); } finally { lib.Post.collection.insertOne = watch; }
  assert.ok(seen.length > 10 && seen.every((demo) => demo === true), JSON.stringify(seen.slice(0, 5)));
});

it('it is built, and every page a college would be shown has something to say', async () => {
  await lib.Institute.create({ key: REAL, name: REAL, slug: 'real-college' });
  const { students, alumni, visitors } = await build(PASSWORD);
  assert.ok(students > 250 && alumni > 300);
  assert.equal(visitors, 0);

  const [report, ready, use, learning] = await Promise.all([lib.report.buildCampusReport(DEMO), lib.readiness.readinessFor(DEMO), lib.engagement.campusEngagement(DEMO), lib.lessons.learningReport(DEMO)]);
  // Its alumni are not its seniors, however many there are.
  assert.equal(report.cohort.juniors + report.cohort.seniors, students);
  assert.equal(use.members, students);
  assert.ok(report.weeklySessions.every(({ value }) => value > 0));
  assert.ok(report.byTrack.length >= 8);
  // One thing for the office to act on: a report with nothing wrong in it shows nothing.
  assert.ok(report.gaps.length > 0);
  assert.ok(ready.trend.length >= 10);
  const line = ready.trend.map(({ value }) => value as number);
  assert.ok(line.every((value, index) => index === 0 || value >= line[index - 1]), 'it only ever gets better');
  assert.ok(use.features.every(({ people }) => people > 0), JSON.stringify(use.features));
  assert.equal(learning.hardest[0].lesson, 'The rules, in five minutes');

  const nikhil = idOf(NIKHIL.email);
  const standing = await lib.league.leagueOf(nikhil);
  const mine = standing?.table?.rows.find(({ user }) => user === String(nikhil));
  assert.ok(mine && mine.place <= standing!.table!.climb, 'in reach of going up');
  assert.equal((await lib.league.lastResult(nikhil))?.moved, 1);
  assert.equal(await lib.Ledger.countDocuments({ user: nikhil, day: (await import('@campus/core/time')).dayKey() }), 0, 'his day has not begun');
  assert.ok(await lib.Slot.exists({ bookedBy: nikhil, mentor: idOf(FARAH.email), status: 'booked' }));
  // Nobody in it can be written to.
  assert.equal(await lib.User.countDocuments({ 'memberships.campus': DEMO, email: { $not: /@demo\.example$/ } }), 0);
});

it('building it again puts it back, leaves sign-ins as they were, and touches nobody else', async () => {
  const outsider = await real();
  const post = await lib.Post.create({ author: outsider._id, campus: REAL, content: 'Still here', category: 'general', audience: 'everyone' });
  const comp = await lib.Comp.create({ title: 'Open to all', host: 'Someone', registrationDeadline: new Date(Date.now() + 86_400_000), url: 'https://example.com', campuses: [], savedBy: [outsider._id, idOf(NIKHIL.email)] });
  const visitor = await real(DEMO, { name: 'A Visitor' });
  await lib.Post.create({ author: visitor._id, campus: DEMO, content: 'Trying it out', category: 'general' });
  const admin = idOf(STAFF.admin.email);
  const passing = await real(DEMO, { name: 'Passing Through', email: 'passing@demo.example' });
  await lib.User.updateMany({ _id: { $in: [admin, idOf(NIKHIL.email), passing._id] } }, { $set: { twoFactor: { enabledAt: new Date(), secret: 'sealed', recoveryCodes: ['one'] } } });
  await lib.Institute.updateOne({ key: DEMO }, { $set: { hosts: ['demo.example.org'], name: 'Renamed in a call' } });
  const counts = async () => Object.fromEntries(await Promise.all(['Post', 'Application', 'InterviewSlot', 'AlumniRecord', 'LessonStat', 'Gift', 'CardMemory', 'WeekScore'].map(async (name) => [name, await lib.models.find(({ modelName }) => modelName === name)!.countDocuments({})])));
  const before = await counts();

  // Stopped halfway, as when a connection drops: everything gone, and nothing yet in its place.
  await clearDemo(await signInsAt());
  assert.equal(await lib.Post.countDocuments({ campus: DEMO }), 0);
  assert.ok(await lib.User.exists({ _id: admin }), 'the account that has two-step verification is still there');
  const { visitors } = await build(PASSWORD);
  assert.equal(visitors, 1);
  assert.deepEqual(await counts(), { ...before, Post: before.Post - 1 }, 'only what the visitor wrote is gone');
  const again = await lib.User.findById(admin).select('+twoFactor.secret +twoFactor.recoveryCodes').lean();
  assert.deepEqual([again?.twoFactor?.secret, again?.twoFactor?.recoveryCodes], ['sealed', ['one']]);
  assert.ok((await lib.User.findById(idOf(NIKHIL.email)).lean())?.twoFactor?.enabledAt);
  assert.equal(await lib.User.exists({ _id: passing._id }), null);
  assert.ok(await lib.Post.exists({ _id: post._id }));
  assert.deepEqual((await lib.Comp.findById(comp._id).lean())!.savedBy.map(String), [String(outsider._id)]);
  assert.ok(await lib.User.exists({ _id: visitor._id }));
  const college = await lib.Institute.findOne({ key: DEMO }).lean();
  assert.deepEqual([college?.name, college?.hosts, college?.demo], [DEMO, ['demo.example.org'], true]);
});

it('nobody real meets anyone made up, and whoever is shown it never sees anyone real', async () => {
  lib.institutes.forget();
  const outsider = await real(REAL, { karma: 5 });
  assert.equal(await lib.reach.sharedFeedOf(DEMO), null);
  assert.ok(!(await lib.reach.sharedFeedOf(REAL))!.includes(DEMO));

  const seenFrom = async (campus: string) => (await lib.game.getLeaderboard({ campus, everywhere: true }, 'karma', 500)).map(({ campus: from }) => from);
  assert.deepEqual([...new Set(await seenFrom(DEMO))], [DEMO]);
  assert.deepEqual([...new Set(await seenFrom(REAL))], [REAL]);

  const open = (campus: string, by: Types.ObjectId) => lib.Room.create({ title: 'Open to every college', topic: 'x', campus, isGlobal: true, createdBy: by, expiresAt: new Date(Date.now() + 86_400_000) });
  const [theirs, ours] = [await open(REAL, outsider._id), await open(DEMO, idOf(NIKHIL.email))];
  for (const [room, from, may] of [[theirs, REAL, true], [theirs, 'Another College', true], [theirs, DEMO, false], [ours, DEMO, true], [ours, REAL, false]] as const) assert.equal(await lib.rooms.mayEnter(room, from), may, `${room.campus} from ${from}`);
  assert.deepEqual(await lib.demo.openTo(REAL), { campus: { $nin: [DEMO] } });
  assert.deepEqual(await lib.demo.openTo(DEMO), { campus: DEMO });
});

it('it is never sent a bill, or held back for not paying one', async () => {
  const startedAt = new Date(Date.now() - 400 * 86_400_000);
  await lib.Institute.updateMany({ key: { $in: [DEMO, REAL] } }, { $set: { pilot: { startedAt, weeks: 4, goals: { joined: 1, returned: 1, answered: 1 } } } });
  await lib.PlatformBilling.PlatformBilling.updateOne({}, { $set: { openedAt: startedAt } }, { upsert: true });
  const states = new Map((await lib.billing.allStandings()).map(({ institute, standing }) => [institute.key, standing.state]));
  assert.deepEqual([states.get(DEMO), states.get(REAL)], ['free', 'limited']);
});

it('taking it away leaves nothing, unless someone real is still in it', async () => {
  await assert.rejects(remove(), /1 real account/);
  await lib.User.deleteMany({ name: 'A Visitor' });
  await remove();
  for (const model of lib.models) if (model.schema.path('campus')) assert.equal(await model.countDocuments({ campus: DEMO }), 0, model.modelName);
  assert.equal(await lib.User.countDocuments({ email: /@demo\.example$/ }), 0);
  assert.equal(await lib.Institute.countDocuments({ key: DEMO }), 0);
  assert.equal(await lib.User.countDocuments({ campus: REAL }) > 0, true);
});

it('seniors are the people in their later years, and a career chat is not a mock', async () => {
  const campus = 'Counted College';
  const member = (role: Actor['role'], senior: boolean, more: object = {}) => {
    seq += 1;
    const standing = { campus, batch: '2025-27', years: 2, year: senior ? 2 : 1, senior, role };
    return lib.User.create({ name: `Counted ${seq}`, email: `counted${seq}@real.edu`, ...standing, memberships: [standing], ...more });
  };
  const [one, two] = [await member('student', false), await member('student', false)];
  const host = await member('mentor', true, { mentorProfile: { acceptingBookings: true, offers: [], weeklyCapacity: 3, headline: '', companies: [] } });
  await member('mentor', true);
  for (let i = 0; i < 6; i += 1) await member('alumni', true);
  await member('placement_office', true);
  const held = (bookedBy: Types.ObjectId, sessionType: 'viva' | 'career_chat') => lib.Slot.create({ mentor: host._id, campus, startAt: new Date(Date.now() - 7_200_000), endAt: new Date(Date.now() - 3_600_000), sessionType, status: 'completed', completedAt: new Date(), bookedBy });
  await held(one._id, 'viva');
  await held(two._id, 'career_chat');
  assert.deepEqual(await lib.batch.batchAt(campus), { juniors: 2, seniors: 2, hosting: 1, active30d: 0, practised: 1 });
});
