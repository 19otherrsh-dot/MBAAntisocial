import type { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { institutes } from '@campus/core/institutes/directory';
import { MODERATOR_ROLES } from '@campus/core/constants';
import { membersOf } from '@campus/core/membership/access';
import Application from '@campus/core/models/Application';
import Cv from '@campus/core/models/Cv';
import LessonProgress from '@campus/core/models/LessonProgress';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import PlacementSeason from '@campus/core/models/PlacementSeason';
import Post from '@campus/core/models/Post';
import Resource from '@campus/core/models/Resource';
import Task from '@campus/core/models/Task';
import User from '@campus/core/models/User';
import { portalOf } from '@campus/core/portals';
import { DAY_MS } from '@campus/core/time';

/**
 * What to do first, for someone who has just arrived. All of it can be done
 * alone and at an empty college, unlike the daily quests or the season path.
 * Each step knows from the data whether it has happened, so nobody ticks boxes.
 * A new step is a new entry in a list below.
 */
interface StartStep {
  id: string;
  title: string;
  why: string;
  href: string;
  action: string;
  done: (actor: Actor) => Promise<boolean>;
}
export type StartItem = Omit<StartStep, 'done'> & { done: boolean };

/** Long enough to settle in. After that the page is theirs. */
const SETTLED_AFTER = 30 * DAY_MS;
/** Few enough to be the first ones in, and enough that they find each other. */
const FIRST_STUDENTS = 10;

const some = async (found: Promise<{ _id: Types.ObjectId } | null>) => (await found) !== null;

const HELLO: StartStep = { id: 'hello', title: 'Say hello on the feed', why: 'Ask something, or say what you are working on. Somebody has the same question.', href: '/feed', action: 'Write a post', done: ({ id }) => some(Post.exists({ author: id })) };

const student = (actor: Actor): StartStep[] => {
  const { anEmployer } = portalOf(actor.portal).words;
  return [
    { id: 'lesson', title: 'Finish your first lesson', why: 'Six quick questions about what you study. It takes about two minutes.', href: '/home', action: 'Start', done: ({ id }) => some(LessonProgress.exists({ user: id, stars: { $gt: 0 } })) },
    { id: 'task', title: 'Add what is due this week', why: 'One list for assignments, exams and everything with a date, and a reminder before each.', href: '/tasks', action: 'Add a task', done: ({ id }) => some(Task.exists({ user: id })) },
    { id: 'cv', title: 'Start your CV', why: 'Write each thing down once, while you remember it. Versions for each job come later.', href: '/cv', action: 'Start writing', done: ({ id }) => some(Cv.exists({ user: id })) },
    { id: 'target', title: `Track ${anEmployer} you would like`, why: 'You see what your college was asked there, and hear about visits and deadlines.', href: '/pipeline', action: 'Track one', done: ({ id }) => some(Application.exists({ user: id })) },
    HELLO,
  ];
};

const SENIOR: readonly StartStep[] = [
  { id: 'slot', title: 'Open a slot for a junior', why: 'You choose when and how many. This is what juniors cannot get anywhere else.', href: '/sessions?view=hosting', action: 'Publish a slot', done: ({ id }) => some(InterviewSlot.exists({ mentor: id })) },
  { id: 'question', title: 'Write down what you were asked', why: 'One question from one interview. It prepares everyone after you.', href: '/intel', action: 'Log a question', done: ({ id }) => some(InterviewQuestion.exists({ contributor: id })) },
  { id: 'notes', title: 'Share your best notes', why: 'The set you would have wanted in first year.', href: '/resources', action: 'Share notes', done: ({ id }) => some(Resource.exists({ author: id })) },
  HELLO,
];

const STAFF: readonly StartStep[] = [
  { id: 'season', title: 'Set this season’s dates', why: 'Every student gets a countdown, and a plan for the day.', href: '/season', action: 'Set dates', done: ({ campus }) => some(PlacementSeason.exists({ campus })) },
  { id: 'library', title: 'Put in the first few things', why: 'Notes, past papers, or interview questions. Nobody stays in an empty room.', href: '/resources', action: 'Share notes', done: async ({ campus }) => (await some(Resource.exists({ campus }))) || some(InterviewQuestion.exists({ campus })) },
  { id: 'seniors', title: 'Ask three seniors to open a slot', why: 'Juniors come for seniors. Start with the ones you know.', href: '/sessions', action: 'See slots', done: ({ campus }) => some(InterviewSlot.exists({ campus })) },
];

const ADMIN: readonly StartStep[] = [
  { id: 'look', title: 'Give it your college’s look', why: 'Your logo and your colour, on every page.', href: '/admin?tab=college', action: 'Add a logo', done: async ({ campus }) => { const look = (await institutes.byKey(campus))?.branding; return Boolean(look?.logoUrl || look?.colour); } },
  { id: 'help', title: 'Choose who answers reports', why: 'Students can report a post. Someone has to read it: invite them, or give a person here the role.', href: '/admin', action: 'Choose someone', done: ({ campus, id }) => some(User.exists({ ...membersOf(campus, { role: { $in: MODERATOR_ROLES } }), _id: { $ne: id } })) },
  ...STAFF,
  { id: 'students', title: 'Invite your students', why: `They sign up with their college email. The first ${FIRST_STUDENTS} make it worth coming back for the rest.`, href: '/admin', action: 'Invite', done: async ({ campus }) => (await User.countDocuments(membersOf(campus, { role: { $in: ['student', 'mentor'] } }), { limit: FIRST_STUDENTS })) >= FIRST_STUDENTS },
];

const stepsFor = (actor: Actor): readonly StartStep[] => {
  if (actor.isAdmin) return ADMIN;
  if (actor.role === 'placement_office') return STAFF;
  if (actor.role === 'alumni') return [];
  return actor.senior ? SENIOR : student(actor);
};

/** The steps, or none for someone who has done them all or been here a while. */
export async function startFor(actor: Actor, now: Date = new Date()): Promise<StartItem[]> {
  const steps = stepsFor(actor);
  if (!actor.canReadReport) {
    const joined = await User.findById(actor.id).select('createdAt').lean();
    if (!joined || now.getTime() - new Date(joined.createdAt).getTime() > SETTLED_AFTER) return [];
  }
  const items = await Promise.all(steps.map(async ({ done, ...step }) => ({ ...step, done: await done(actor) })));
  return items.every(({ done }) => done) ? [] : items;
}
