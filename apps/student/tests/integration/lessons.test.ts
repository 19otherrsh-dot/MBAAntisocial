/** Lessons and what follows from them, and colleges that ask about the platform, against a real database. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import type { Answer } from '@campus/core/lessons/mark';
import type { Item } from '@campus/core/lessons/types';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { startOfDay } from '@campus/core/time';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Progress: (await import('@campus/core/models/LessonProgress')).default,
  Enquiry: (await import('@campus/core/models/Enquiry')).default,
  Notification: (await import('@campus/core/models/Notification')).default,
  course: await import('@campus/core/lessons/course'),
  lessons: await import('@campus/core/lessons/service'),
  college: await import('@campus/core/lessons/college'),
  report: await import('@campus/core/lessons/report'),
  Audit: (await import('@campus/core/models/AuditLog')).default,
  lifecycle: await import('@campus/core/account/lifecycle'),
  enquiries: await import('@campus/core/enquiries/service'),
  form: await import('@campus/core/enquiries/form'),
  game: await import('@/lib/game/state'),
  gamification: await import('@/lib/gamification'),
  quests: await import('@/lib/game/quests'),
  reminders: await import('@/lib/jobs/reminders'),
  lessonTime: (await import('@/lib/jobs/lesson-reminders')).LESSON_TIME,
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('lessons', async () => { lib = await load(); });

const refuses = (code: number) => (error: { status?: number }) => error.status === code;
let seq = 0;
async function student(portal: Actor['portal'] = 'law'): Promise<Pick<Actor, 'id' | 'portal' | 'campus' | 'role'>> {
  seq += 1;
  const standing = { campus: 'Demo University', batch: '2025-30', portal, course: '', department: '', years: 5, year: 1, senior: false, role: 'student' as const };
  const user = await lib.User.create({ name: `Learner ${seq}`, email: `learner${seq}@x.edu`, ...standing, memberships: [{ ...standing, joinedAt: new Date() }] });
  return { id: String(user._id), portal, campus: standing.campus, role: standing.role };
}
const rightTo = (item: Item): Answer => (item.kind === 'judge' ? item.so : item.kind === 'order' ? item.steps.map((_, index) => index) : item.kind === 'match' ? item.pairs.map((_, index): [number, number] => [index, index]) : 0);
const wrongTo = (item: Item): Answer => (item.kind === 'judge' ? !item.so : item.kind === 'order' ? item.steps.map((_, index) => index).reverse() : item.kind === 'match' ? [[0, 1], ...item.pairs.map((_, index): [number, number] => [index, index])] : 1);
/** Answers a whole lesson, with so many wrong at first. */
const answers = (items: readonly Item[], wrong = 0) => ({ answers: items.map((item, index) => ({ ref: item.ref, answer: index < wrong ? wrongTo(item) : rightTo(item) })) });

it('lessons open one after another, keep the best stars, and bring mistakes back', async () => {
  const who = await student();
  const { openLesson, finishLesson, course } = lib.lessons;
  const [first, second, , review] = (await course(who)).units[0].stops;
  assert.equal((await course(who)).next?.id, first.id);
  await assert.rejects(openLesson(who, second.id), refuses(409));
  await assert.rejects(openLesson(who, 'no-such-lesson'), refuses(404));

  const sheet = await openLesson(who, first.id);
  const outcome = await finishLesson(who, first.id, answers(sheet.items, 2));
  assert.deepEqual(outcome, { right: sheet.items.length - 2, asked: sheet.items.length, stars: 2, first: true });
  let now = await course(who);
  assert.deepEqual([now.mistakes, now.done, now.next?.id], [2, 1, second.id]);

  // The two that went wrong wait, and leave once they are put right. One that goes wrong again stays.
  const back = await openLesson(who, 'mistakes');
  assert.deepEqual(back.items.map(({ ref }) => ref), sheet.items.slice(0, 2).map(({ ref }) => ref));
  await finishLesson(who, 'mistakes', answers(back.items, 1));
  assert.equal((await course(who)).mistakes, 1);
  await finishLesson(who, 'mistakes', answers((await openLesson(who, 'mistakes')).items));
  assert.equal((await course(who)).mistakes, 0);
  // Sent a second time, as a phone does when the first answer got lost.
  assert.equal((await finishLesson(who, 'mistakes', answers(back.items))).stars, 0);

  // Better replaces worse, and worse does not replace better.
  assert.deepEqual([(await finishLesson(who, first.id, answers(sheet.items))).first, (await finishLesson(who, first.id, answers(sheet.items, 5))).stars], [false, 1]);
  assert.equal((await course(who)).units[0].stops[0].stars, 3);

  // The review opens after the last lesson, and takes from all of them.
  await assert.rejects(openLesson(who, review.id), refuses(409));
  for (const { id } of (await course(who)).units[0].stops.slice(1, 3)) await finishLesson(who, id, answers((await openLesson(who, id)).items));
  const mixed = await openLesson(who, review.id);
  assert.equal(mixed.items.length, lib.course.REVIEW_LENGTH);
  assert.deepEqual((await openLesson(who, review.id)).items, mixed.items, 'the same all day');
  await finishLesson(who, review.id, answers(mixed.items, 1));
  now = await course(who);
  assert.deepEqual([now.units[0].stops[3].stars, now.done], [2, 4]);
});

it('a lesson has to be done to count, and is only ever one’s own', async () => {
  const [who, other] = [await student('engineering'), await student('engineering')];
  const { openLesson, finishLesson, course } = lib.lessons;
  const { id } = (await course(who)).next!;
  const { items } = await openLesson(who, id);
  const all = answers(items).answers;
  await assert.rejects(finishLesson(who, id, { answers: all.slice(1) }), refuses(422));
  await assert.rejects(finishLesson(who, id, { answers: [...all.slice(1), all[1]] }), refuses(422));
  await assert.rejects(finishLesson(who, id, { answers: [...all.slice(1), { ref: 'money-1.0', answer: 0 }] }), refuses(422));
  // A law lesson is not on an engineer's path.
  await assert.rejects(openLesson(who, 'judgments-1'), refuses(404));
  await finishLesson(who, id, { answers: all });
  assert.deepEqual([(await course(who)).done, (await course(other)).done], [1, 0]);

  const kept = await lib.lifecycle.exportAccount(who.id);
  assert.deepEqual((kept.lessons as Array<{ lesson: string; stars: number }>).map(({ lesson, stars }) => [lesson, stars]), [[id, 3]]);
  await lib.lifecycle.deleteAccount(who.id);
  assert.equal(await lib.Progress.countDocuments({ user: who.id }), 0);
});

it('a college’s own unit goes from a draft to its students’ path, and to nobody else’s', async () => {
  const { createUnit, addLesson, saveLesson, publish, unitPage, orderLessons, deleteLesson, deleteUnit, changeUnit } = lib.college;
  const office = { id: String(new Types.ObjectId()), name: 'Office', campus: 'Own College', role: 'placement_office' as const };
  const [lawyer, engineer] = await Promise.all((['law', 'engineering'] as const).map(async (portal) => ({ ...(await student(portal)), campus: office.campus })));
  const elsewhere = { ...(await student('law')), campus: 'Other College' };
  const question = (ask: string) => ({ kind: 'choose' as const, ask, options: ['Yes', 'No'], why: '' });

  const { id } = await createUnit(office, { title: 'How placements work', about: '', portals: ['law'] });
  await assert.rejects(publish(office, id, true), refuses(409));
  const [first, second] = [await addLesson(office, id, { title: 'The rules' }), await addLesson(office, id, { title: 'The day' })];
  const ask = (count: number) => Array.from({ length: count }, (_, index) => question(`Question ${index}?`));
  await saveLesson(office, id, first.key, { title: 'The rules', exercises: ask(5) });
  await saveLesson(office, id, second.key, { title: 'The day', exercises: ask(2) });
  const own = async (who: typeof lawyer) => (await lib.lessons.course(who)).units.filter((unit) => unit.own);
  assert.deepEqual(await own(lawyer), [], 'not while it is a draft');
  await publish(office, id, true);
  // Only the finished lesson, only for the field it is for, and only at this college.
  const [unit] = await own(lawyer);
  assert.deepEqual(unit.stops.map(({ title, state }) => [title, state]), [['The rules', 'next']]);
  assert.deepEqual([(await own(engineer)).length, (await own(elsewhere)).length], [0, 0]);
  await assert.rejects(lib.lessons.openLesson(elsewhere, unit.stops[0].id), refuses(404));

  // A second one brings the review along. The other way round, and the first opens the second.
  await saveLesson(office, id, second.key, { title: 'The day', exercises: ask(4) });
  await orderLessons(office, id, { order: [second.key, first.key] });
  assert.deepEqual((await own(lawyer))[0].stops.map(({ title, state }) => [title, state]), [['The day', 'next'], ['The rules', 'locked'], ['Unit review', 'locked']]);

  // A mistake is known by its question, wherever that is moved to, and goes with it when it is deleted.
  const { items } = await lib.lessons.openLesson(lawyer, (await own(lawyer))[0].stops[0].id);
  await lib.lessons.finishLesson(lawyer, (await own(lawyer))[0].stops[0].id, answers(items, 1));
  const kept = (await unitPage(office.campus, id)).lessons[0].exercises as ReturnType<typeof ask>;
  await saveLesson(office, id, second.key, { title: 'The day', exercises: [...kept].reverse() });
  const back = await lib.lessons.openLesson(lawyer, 'mistakes');
  assert.deepEqual(back.items.map(({ ref }) => ref), [items[0].ref]);
  await saveLesson(office, id, second.key, { title: 'The day', exercises: kept.slice(1) });
  assert.equal((await lib.lessons.course(lawyer)).mistakes, 0);

  // Somebody at another college cannot touch any of it.
  const stranger = { ...office, campus: 'Other College' };
  for (const attempt of [() => unitPage(stranger.campus, id), () => publish(stranger, id, false), () => changeUnit(stranger, id, { title: 'x', about: '', portals: [] }), () => saveLesson(stranger, id, first.key, { title: 'x', exercises: [] }), () => deleteLesson(stranger, id, first.key), () => deleteUnit(stranger, id)]) await assert.rejects(attempt, refuses(404));
  await deleteUnit(office, id);
  assert.deepEqual(await own(lawyer), []);
  assert.deepEqual((await lib.Audit.find({ campus: office.campus }).sort({ _id: 1 }).lean()).map(({ action }) => action), ['lessons.published', 'lessons.deleted']);
});

it('staff see what a batch finds hard once enough have done it, and nothing before', async () => {
  const campus = 'Figures College';
  const people = await Promise.all(Array.from({ length: 12 }, async () => ({ ...(await student('law')), campus })));
  const { id } = (await lib.lessons.course(people[0])).next!;
  const { items } = await lib.lessons.openLesson(people[0], id);
  // Everybody misses the first. Staff trying it, and a second go, count for nothing.
  for (const who of people.slice(0, 9)) await lib.lessons.finishLesson(who, id, answers(items, 1));
  await lib.lessons.finishLesson(people[0], id, answers(items));
  await lib.lessons.finishLesson({ ...people[10], role: 'admin' }, id, answers(items));
  assert.deepEqual(await lib.report.learningReport(campus), { hardest: [], lessons: [] });
  await lib.lessons.finishLesson(people[9], id, answers(items, 1));
  const report = await lib.report.learningReport(campus);
  assert.deepEqual(report.lessons.map(({ people: count }) => count), [10]);
  assert.deepEqual(report.hardest.map(({ ref, share }) => [ref, share]), [[items[0].ref, 'nearly_none']]);
});

it('a finished lesson counts for the day’s goal and its quest, once', async () => {
  const who = await student('medicine');
  const entity = new Types.ObjectId();
  const paid = [await lib.gamification.award(who.id, 'lesson_done', { entity }), await lib.gamification.award(who.id, 'lesson_done', { entity })];
  assert.deepEqual(paid.map(({ amount }) => amount), [10, 0]);
  const state = await lib.game.loadGameState(who.id, who.campus);
  assert.equal(state.today.xp, 10);
  assert.equal(state.achievements.find(({ key }) => key === 'quick_study')?.tier, 1);
  assert.equal(state.quests.filter(({ key }) => lib.quests.LESSON_QUESTS.some((quest) => quest.key === key)).length, 1);
});

it('a reminder comes at the hour someone chose, once, and not after a lesson', async () => {
  const [seven, nine, done, never] = await Promise.all([student(), student(), student(), student()]);
  for (const [who, practiceAt] of [[seven, 19], [nine, 21], [done, 19], [never, null]] as const) await lib.User.updateOne({ _id: who.id }, { $set: { practiceAt } });
  await lib.gamification.award(done.id, 'lesson_done', { entity: new Types.ObjectId() });
  /** Today, by the clock in India. */
  const at = (hour: number) => new Date(startOfDay().getTime() + hour * 3_600_000 + 5 * 60_000);
  const sent = async (hour: number) => (await lib.reminders.runReminders(at(hour), [lib.lessonTime])).sent.lesson_time;
  const told = async (who: { id: string }) => lib.Notification.countDocuments({ user: who.id, kind: 'lesson_time' });
  assert.deepEqual([await sent(18), await sent(19), await sent(20)], [0, 1, 0]);
  assert.deepEqual([await told(seven), await told(nine), await told(done), await told(never)], [1, 0, 0, 0]);
  // Hours late is not when they asked. Nor is the middle of the night.
  assert.equal(await sent(23), 1, 'nine o’clock, two hours late');
  assert.equal(await sent(1), 0);
  // The next day’s takes the place of this one.
  await lib.Notification.updateMany({ user: seven.id }, { $set: { createdAt: new Date(Date.now() - 86_400_000) } }, { timestamps: false });
  assert.equal((await lib.reminders.runReminders(new Date(at(19).getTime() + 86_400_000), [lib.lessonTime])).sent.lesson_time, 2);
  assert.equal(await told(seven), 1);
});

it('a college that asks is written down once, the platform team hears of it, and it does not stay for ever', async () => {
  const boss = await lib.User.create({ name: 'Runs It', email: 'boss@x.edu', campus: 'Demo University', batch: 'Staff', year: 1, role: 'student', platformRole: 'operator', memberships: [] });
  const given = lib.form.enquirySchema.parse({ name: 'Asha Rao', email: ' Asha@College.example ', college: 'Sample Institute', role: 'placement', size: 'medium' });
  assert.equal(given.email, 'asha@college.example');
  for (const bad of [{ email: 'nope' }, { role: 'king' }, { phone: 'call me' }, { college: '' }]) assert.equal(lib.form.enquirySchema.safeParse({ ...given, ...bad }).success, false, JSON.stringify(bad));

  await lib.enquiries.enquire(given);
  await lib.enquiries.enquire({ ...given, message: 'We have three campuses.' });
  await lib.enquiries.enquire({ ...given, email: 'robot@spam.example', website: 'http://spam.example' });
  const { enquiries, counts } = await lib.enquiries.enquiries(undefined, { page: 1, limit: 20 });
  assert.deepEqual(enquiries.map(({ college, message, state }) => [college, message, state]), [['Sample Institute', 'We have three campuses.', 'new']]);
  assert.equal(counts.new, 1);
  const told = await lib.Notification.find({ user: boss._id }).lean();
  assert.deepEqual(told.map(({ kind, href }) => [kind, href]), [['enquiry', '/platform?tab=enquiries']]);

  const [{ _id }] = enquiries;
  const until = async () => (await lib.Enquiry.findById(_id).lean())!.forgetAt.getTime() - Date.now();
  const open = await until();
  await lib.enquiries.moveEnquiry({ id: _id, state: 'lost', note: 'Next year.' });
  assert.ok((await until()) < open, 'a settled one goes sooner');
  assert.equal((await lib.enquiries.enquiries(undefined, { page: 1, limit: 20 })).enquiries.length, 0);
  assert.equal((await lib.enquiries.enquiries('lost', { page: 1, limit: 20 })).enquiries[0].note, 'Next year.');
  // Asking again later is a new talk.
  await lib.enquiries.enquire(given);
  assert.equal(await lib.Enquiry.countDocuments({ email: given.email }), 2);
  await lib.enquiries.forgetEnquiry(_id);
  await assert.rejects(lib.enquiries.forgetEnquiry(_id), refuses(404));
});
