import type { QueryFilter } from 'mongoose';
import User, { type IUser } from '@campus/core/models/User';
import Resource from '@campus/core/models/Resource';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import { sendEmail } from '@campus/core/email';
import { env } from '@campus/core/env';
import { instituteFor, institutes } from '@campus/core/institutes/directory';
import { enqueue, type JobHandler } from '@campus/core/jobs/queue';
import { membersOf } from '@campus/core/membership/access';
import { giveBackUsage, takeUsage } from '@campus/core/plans/usage';
import { dayKey, startOfWeek } from '@campus/core/time';
import { pluralise } from '@campus/core/utils';

/**
 * The weekly digest: one job per college, one email per person who asked for
 * it. Someone at two colleges gets one for each, about each.
 */
interface DigestPayload {
  campus: string;
}

interface Progress {
  after: string;
  sent: number;
}

type Send = typeof sendEmail;

async function contentFor(campus: string, now: Date) {
  const [resources, openSlots] = await Promise.all([
    Resource.find({ campus, createdAt: { $gte: new Date(now.getTime() - 7 * 86_400_000) }, hiddenAt: { $exists: false } })
      .sort({ upvoteCount: -1 })
      .limit(3)
      .select('title course upvoteCount')
      .lean(),
    InterviewSlot.countDocuments({ campus, status: 'available', startAt: { $gte: now } }),
  ]);
  return [
    ...(resources.length > 0
      ? [{ heading: 'Most useful new notes', lines: resources.map((r) => `${r.title} (${r.course}) — ${pluralise(r.upvoteCount, 'upvote')}`) }]
      : []),
    ...(openSlots > 0 ? [{ heading: 'Mock sessions', lines: [`${pluralise(openSlots, 'open slot')} to book`] }] : []),
  ];
}

export const digestHandler = (send: Send = sendEmail): JobHandler<DigestPayload> => ({
  type: 'digest.weekly',
  async run({ campus }, job) {
    const sections = await contentFor(campus, new Date());
    if (sections.length === 0) return { done: true, result: { sent: 0, reason: 'nothing new this week' } };
    const { name: college } = await instituteFor(campus);

    let { after, sent }: Progress = (job.cursor as Progress | undefined) ?? { after: '', sent: 0 };
    for (;;) {
      const filter: QueryFilter<IUser> = {
        ...membersOf(campus, { active: true }),
        'notificationPrefs.digest': true,
        ...(after ? { _id: { $gt: after } } : {}),
      };
      const people = await User.find(filter).sort({ _id: 1 }).limit(100).select('name email').lean();
      if (people.length === 0) return { done: true, result: { sent } };

      for (const person of people) {
        if (job.shouldStop()) return { done: false };
        if (!(await takeUsage(campus, 'emails', 1))) return { done: true, result: { sent, reason: 'monthly email limit reached' } };
        after = String(person._id);
        // Saved before sending: after a crash one person may miss a digest, and
        // nobody gets the same one twice.
        await job.save({ after, sent: sent + 1 } satisfies Progress);
        const delivered = await send({
          to: person.email,
          subject: 'Your weekly campus digest',
          intro: `Hi ${person.name.split(' ')[0]} — this week at ${college}.`,
          sections,
          action: { label: 'Book a session', url: `${env.APP_URL}/sessions` },
          footnote: 'You asked for this weekly summary. Turn it off in your profile, under Notifications.',
        });
        if (delivered) sent += 1;
        else await giveBackUsage(campus, 'emails', 1);
      }
    }
  },
});

/** Queues this week's digest for every open college. Running it twice in a week queues nothing new. */
export async function queueDigests(now = new Date()): Promise<number> {
  const week = dayKey(startOfWeek(now));
  const open = (await institutes.list()).filter((institute) => institute.status === 'active' && institute.apps.student);
  const queued = await Promise.all(
    open.map(({ key }) => enqueue({ type: 'digest.weekly', campus: key, payload: { campus: key }, dedupeKey: `digest:${week}:${key}` }))
  );
  return queued.filter(Boolean).length;
}
