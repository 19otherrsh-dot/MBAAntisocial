import type { Chore } from '../jobs/chores';
import { runReminders, type Reminder, type ReminderRule } from '../jobs/reminders';
import { DAY_MS } from '../time';
import { formatDate } from '../utils';
import type { Standing } from './standing';
import { allStandings, applyStandings } from './state';
import { toAdmins } from './tell';

const daysTo = (date: Date, now: Date) => (date.getTime() - now.getTime()) / DAY_MS;
type Message = { id: string; when(standing: Standing, now: Date): boolean; title(standing: Standing): string; body(standing: Standing): string };

/** What a college's admins hear, and when. The first that applies is the one sent. */
const MESSAGES: readonly Message[] = [
  { id: 'limited', when: ({ state }) => state === 'limited', title: () => 'Your college’s plan has ended', body: () => 'Everything is still here and everyone can still sign in. Nobody new can join, and bulk email, uploads and AI are off, until you choose a plan.' },
  { id: 'ended', when: ({ state }) => state === 'grace', title: ({ trial, endsAt }) => `Your ${trial ? 'trial' : 'plan'} ended on ${formatDate(endsAt!)}`, body: ({ limitedAt }) => `Nothing changes until ${formatDate(limitedAt!)}. After that nobody new can join, and bulk email, uploads and AI stop, until you choose a plan.` },
  { id: '7d', when: ({ state, endsAt }, now) => state !== 'free' && daysTo(endsAt!, now) <= 7, title: ({ trial, endsAt }) => `Your ${trial ? 'trial' : 'plan'} ends on ${formatDate(endsAt!)}`, body: () => 'Choose a plan now and nothing is interrupted.' },
  { id: '30d', when: ({ state, endsAt }, now) => state !== 'free' && daysTo(endsAt!, now) <= 30, title: ({ trial, endsAt }) => `Your ${trial ? 'trial' : 'plan'} ends on ${formatDate(endsAt!)}`, body: () => 'If your college needs a quotation or a purchase order, this is a good time to start.' },
];

export const collegePlans: ReminderRule = {
  name: 'college_plan',
  async collect(now) {
    const all = await allStandings(now);
    const due = all.flatMap(({ institute, standing }) => {
      const message = institute.status === 'active' ? MESSAGES.find(({ when }) => when(standing, now)) : undefined;
      return message ? [{ institute, standing, message }] : [];
    });
    const reminders: Reminder[] = [];
    for (const { institute, standing, message } of due) {
      for (const notification of await toAdmins(institute.key, { title: message.title(standing), body: message.body(standing) })) {
        reminders.push({ key: `plan:${institute.id}:${standing.endsAt!.getTime()}:${message.id}:${String(notification.user)}`, notification });
      }
    }
    return reminders;
  },
};

/** Holds back colleges whose plans have run out, lets go of ones that have renewed, and tells their admins what is coming. */
export const COLLEGE_PLANS: Chore = {
  name: 'college plans',
  async run() {
    await applyStandings(await allStandings());
    await runReminders(new Date(), [collegePlans]);
  },
};
