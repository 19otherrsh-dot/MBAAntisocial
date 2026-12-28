/** What must stay true when there are many of everything. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { it, isolatedDatabase } from '@campus/core/testing/db';

const load = async () => ({
  Message: (await import('@campus/core/models/Message')).default,
  User: (await import('@campus/core/models/User')).default,
  Task: (await import('@campus/core/models/Task')).default,
  ReminderLog: (await import('@campus/core/models/ReminderLog')).default,
  Conversation: (await import('@campus/core/models/Conversation')).default,
  reminders: await import('@/lib/jobs/reminders'),
  runner: await import('@campus/core/jobs/reminders'),
  week: await import('@campus/core/league/week'),
  game: await import('@/lib/gamification'),
  membership: await import('@campus/core/membership/service'),
  messaging: await import('@campus/core/messaging/conversations'),
  cache: await import('@campus/core/cache'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('scale', async () => { lib = await load(); });
let seq = 0;
const person = async (campus: string, more: object = {}) =>
  String((await lib.User.create({ name: `Person ${(seq += 1)}`, email: `scale${seq}@example.edu`, password: 'password123', campus, batch: '2025-27', portal: 'management', year: 1, role: 'student', ...more }))._id);

it('everyone with something due is reminded once, however many there are', async () => {
  const due = new Date(Date.now() + 5 * 3_600_000);
  const people = Array.from({ length: 1_100 }, () => new Types.ObjectId());
  await lib.Task.insertMany(people.map((user, i) => ({ user, title: `Due ${i}`, status: 'pending', dueAt: due })));
  const rule = lib.reminders.REMINDER_RULES.filter(({ name }) => name === 'task_due');
  // Out of time straight away, a run leaves the rest for the next.
  const cut = await lib.runner.runReminders(new Date(), rule, 1);
  assert.equal(cut.unfinished, true);
  const rest = await lib.reminders.runReminders(new Date(), rule);
  assert.equal(rest.unfinished, false);
  assert.equal(cut.sent.task_due + rest.sent.task_due, 1_100);
  assert.equal(await lib.ReminderLog.countDocuments({ key: /^task:/ }), 1_100);
  assert.equal((await lib.reminders.runReminders(new Date(), rule)).sent.task_due, 0);
});

it('the weekly league adds up as it goes, and follows who wants to be on it', async () => {
  const campus = 'League';
  const [first, second, hidden] = [await person(campus, { leaderboardOptIn: true }), await person(campus, { leaderboardOptIn: true }), await person(campus)];
  await Promise.all([lib.week.addToWeek(first, 30), lib.week.addToWeek(first, 20), lib.week.addToWeek(second, 40), lib.week.addToWeek(hidden, 500)]);
  const board = await lib.week.weekBoard(campus, second);
  assert.deepEqual(board.top.map(({ user, xp }) => [String(user), xp]), [[first, 50], [second, 40]]);
  assert.deepEqual([board.rank, board.xp, board.gapToNext], [2, 40, 11]);
  assert.equal((await lib.week.weekBoard(campus, hidden)).rank, null);

  await lib.User.updateOne({ _id: hidden }, { $set: { leaderboardOptIn: true } });
  await lib.week.refreshPlace(hidden);
  assert.equal((await lib.week.weekBoard(campus, second)).rank, 3);
  await lib.membership.changeMembership(hidden, campus, { suspendedAt: new Date() });
  assert.equal((await lib.week.weekBoard(campus, second)).rank, 2);

  // What is earned through the game lands there too, and leaves again when it is taken back.
  const entity = new Types.ObjectId();
  const { amount } = await lib.game.award(second, 'resource_shared', { entityType: 'resource', entity });
  assert.equal((await lib.week.weekBoard(campus, second)).xp, 40 + amount);
  await lib.game.revoke(second, 'resource_shared', entity);
  assert.equal((await lib.week.weekBoard(campus, second)).xp, 40);
});

it('a conversation is one line in each person’s list, with what they have not read', async () => {
  const [me, ann, ben] = [await person('Talk'), await person('Talk'), await person('Talk')];
  await lib.messaging.sendMessage(me, ann, 'hello');
  await lib.messaging.sendMessage(ann, me, 'hi');
  await lib.messaging.sendMessage(ann, me, 'are you there?');
  await lib.messaging.sendMessage(me, ben, 'later');
  const mine = await lib.messaging.conversationsOf(me);
  assert.deepEqual(mine.map(({ user, lastMessage, unreadCount }) => [String(user._id), lastMessage, unreadCount]), [[ben, 'later', 0], [ann, 'are you there?', 2]]);
  await lib.messaging.markRead(me, ann);
  assert.equal((await lib.messaging.conversationsOf(me))[1].unreadCount, 0);
  assert.equal((await lib.messaging.conversationsOf(ann))[0].unreadCount, 1);
  assert.deepEqual((await lib.messaging.conversationsOf(me, [new Types.ObjectId(ann)])).map(({ user }) => String(user._id)), [ben]);
  assert.equal(await lib.Conversation.countDocuments({ people: me }), 2);
});

it('an answer is worked out once for everyone asking, and a failure is not kept', async () => {
  let asked = 0;
  const work = async () => { asked += 1; return asked; };
  assert.deepEqual(await Promise.all([lib.cache.remember('a:1', 1000, work, 0), lib.cache.remember('a:1', 1000, work, 10)]), [1, 1]);
  assert.equal(await lib.cache.remember('a:1', 1000, work, 2000), 2);
  lib.cache.forget('a:');
  assert.equal(await lib.cache.remember('a:1', 1000, work, 2001), 3);
  await assert.rejects(lib.cache.remember('b', 1000, async () => { throw new Error('no'); }));
  assert.equal(await lib.cache.remember('b', 1000, async () => 'yes'), 'yes');
});

it('a long conversation comes a page at a time, in order, with nothing missing or twice', async () => {
  const [me, peer, other] = [await person('chat'), await person('chat'), await person('chat')];
  const start = Date.now() - 200 * 60_000;
  await lib.Message.insertMany(
    Array.from({ length: 150 }, (_, i) => ({ sender: i % 3 ? me : peer, receiver: i % 3 ? peer : me, content: `m${i}`, createdAt: new Date(start + i * 60_000), updatedAt: new Date() })),
    { timestamps: false }
  );
  await lib.messaging.sendMessage(other, me, 'not part of it');

  const seen: string[] = [];
  let before: Date | undefined;
  for (;;) {
    const page = await lib.messaging.threadBetween(me, peer, before);
    seen.unshift(...page.messages.map(({ content }) => content));
    before = page.messages[0].createdAt;
    if (!page.hasEarlier) break;
  }
  assert.deepEqual(seen, Array.from({ length: 150 }, (_, i) => `m${i}`));
});

it('a limit on guessing holds across servers, and keeps nobody’s address', async () => {
  const { consume, RATE_LIMITS } = await import('@campus/core/api/rate-limit');
  const { default: RateWindow } = await import('@campus/core/models/RateWindow');
  const key = '203.0.113.7|someone@example.edu';
  // Together, as they would arrive at several servers.
  const tries = await Promise.allSettled(Array.from({ length: RATE_LIMITS.login.limit + 3 }, () => consume('login', key)));
  assert.equal(tries.filter(({ status }) => status === 'rejected').length, 3);
  const windows = await RateWindow.find().lean();
  assert.ok(windows.some(({ count }) => count === RATE_LIMITS.login.limit + 3));
  assert.ok(!JSON.stringify(windows).includes('example.edu') && !JSON.stringify(windows).includes('203.0.113'));
  // What only slows down one busy person is not worth a write each time.
  const kept = windows.length;
  await consume('write', 'someone');
  assert.equal(await RateWindow.countDocuments(), kept);
});
