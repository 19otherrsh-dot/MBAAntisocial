import InterviewSlot from '@campus/core/models/InterviewSlot';
import Task from '@campus/core/models/Task';
import CaseComp from '@campus/core/models/CaseComp';
import Application from '@campus/core/models/Application';
import CompanyVisit from '@campus/core/models/CompanyVisit';
import { placeFor } from '@campus/core/sessions/service';
import { LESSON_TIME } from './lesson-reminders';
import { PRACTICE_RULES } from './practice-reminders';
import { HELP_RULES } from './help-reminders';
import { runReminders as sendReminders, type ReminderRule } from '@campus/core/jobs/reminders';
import { SESSION_TYPE_META, ROUND_TYPE_META, VISIT_KIND_META } from '@campus/core/constants';
import { companyHref } from '@campus/core/company';
import { trackersOf } from '../season/manage';
import { formatDateTime } from '@campus/core/utils';
import { chunksOf } from '@campus/core/batches';

/** The student app’s reminders. How they are sent, once each, is in `@campus/core/jobs/reminders`. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const sessionRule = (label: '24h' | '1h', from: number, to: number): ReminderRule => ({
  name: `session_${label}`,
  async *collect(now) {
    const booked = InterviewSlot.find({
      status: 'booked',
      startAt: { $gt: new Date(now.getTime() + from), $lte: new Date(now.getTime() + to) },
    })
      .populate('mentor', 'name')
      .populate('bookedBy', 'name')
      .lean()
      .cursor();

    for await (const slots of chunksOf(booked)) yield slots.flatMap((slot) => {
      const mentor = slot.mentor as unknown as { _id: unknown; name: string } | null;
      const mentee = slot.bookedBy as unknown as { _id: unknown; name: string } | null;
      if (!mentor || !mentee) return [];
      const kind = SESSION_TYPE_META[slot.sessionType].label.toLowerCase();
      const when = label === '1h' ? 'in an hour' : `tomorrow, ${formatDateTime(slot.startAt)}`;
      const link = slot.meetingLink ? ` Join: ${slot.meetingLink}` : '';
      return [
        {
          key: `session:${String(slot._id)}:${String(mentor._id)}:${label}`,
          notification: {
            user: String(mentor._id),
            kind: 'session_reminder',
            title: `Your ${kind} with ${mentee.name} is ${when}`,
            body: slot.meetingLink ? `Join: ${slot.meetingLink}` : 'Add a meeting link so they can join.',
            ...placeFor(slot, 'mentor'),
            entityType: 'slot',
            entity: String(slot._id),
          },
        },
        {
          key: `session:${String(slot._id)}:${String(mentee._id)}:${label}`,
          notification: {
            user: String(mentee._id),
            kind: 'session_reminder',
            title: `Your ${kind} with ${mentor.name} is ${when}`,
            body: `Bring what you want feedback on.${link}`,
            ...placeFor(slot, 'mentee'),
            entityType: 'slot',
            entity: String(slot._id),
          },
        },
      ];
    });
  },
});

const taskRule: ReminderRule = {
  name: 'task_due',
  async *collect(now) {
    // Daily habits are left out on purpose: a reminder every day for every
    // habit is exactly the nagging the product promises not to do.
    const due = Task.find({
      status: { $ne: 'completed' },
      isTemplate: false,
      recurrenceParent: { $exists: false },
      dueAt: { $gt: now, $lte: new Date(now.getTime() + 24 * HOUR) },
    })
      .select('user title dueAt')
      .lean()
      .cursor();
    for await (const tasks of chunksOf(due)) yield tasks.map((task) => ({
      key: `task:${String(task._id)}`,
      notification: {
        user: String(task.user),
        kind: 'task_due_soon',
        title: `Due ${formatDateTime(task.dueAt!)}: ${task.title}`,
        href: '/tasks',
        entityType: 'task',
        entity: String(task._id),
      },
    }));
  },
};

const compRule: ReminderRule = {
  name: 'comp_deadline',
  async *collect(now) {
    const closing = CaseComp.find({
      archivedAt: { $exists: false },
      registrationDeadline: { $gt: now, $lte: new Date(now.getTime() + 48 * HOUR) },
      'savedBy.0': { $exists: true },
    })
      .select('title host registrationDeadline savedBy')
      .lean()
      .cursor();
    for await (const comps of chunksOf(closing, 50)) yield comps.flatMap((comp) =>
      (comp.savedBy ?? []).map((userId) => ({
        key: `comp:${String(comp._id)}:${String(userId)}`,
        notification: {
          user: String(userId),
          kind: 'comp_deadline' as const,
          title: `Registration closes ${formatDateTime(comp.registrationDeadline)}: ${comp.title}`,
          body: comp.host,
          href: '/comps?saved=true',
          entityType: 'comp',
          entity: String(comp._id),
        },
      }))
    );
  },
};

const roundRule: ReminderRule = {
  name: 'round_tomorrow',
  async *collect(now) {
    const end = new Date(now.getTime() + 24 * HOUR);
    const waiting = Application.find({
      rounds: { $elemMatch: { outcome: 'pending', scheduledAt: { $gt: now, $lte: end } } },
    })
      .select('user company rounds')
      .lean()
      .cursor();
    for await (const applications of chunksOf(waiting)) yield applications.flatMap((application) =>
      application.rounds
        .filter((round) => round.outcome === 'pending' && round.scheduledAt && round.scheduledAt > now && round.scheduledAt <= end)
        .map((round) => ({
          key: `round:${String(round._id)}`,
          notification: {
            user: String(application.user),
            kind: 'round_upcoming' as const,
            title: `${ROUND_TYPE_META[round.type].label} at ${application.company}: ${formatDateTime(round.scheduledAt!)}`,
            body: 'Your campus logged what this panel asked — worth ten minutes tonight.',
            href: companyHref(application.company),
            entityType: 'application',
            entity: String(application._id),
          },
        }))
    );
  },
};

/** Only people tracking the company hear about its visit; everyone else has the calendar. */
const visitRule: ReminderRule = {
  name: 'company_visit',
  async *collect(now) {
    const coming = CompanyVisit.find({
      cancelledAt: { $exists: false },
      startsAt: { $gt: now, $lte: new Date(now.getTime() + 24 * HOUR) },
    })
      .lean()
      .cursor();
    // One at a time: a well-known company can have most of a college following it.
    for await (const visit of coming) {
      yield (await trackersOf(visit)).map((user) => ({
        // The time is part of the key, so a visit that moves is announced again.
        key: `visit:${String(visit._id)}:${visit.startsAt.getTime()}:${user}`,
        notification: {
          user,
          kind: 'company_visit' as const,
          title: `${visit.company} ${VISIT_KIND_META[visit.kind].label.toLowerCase()}: ${formatDateTime(visit.startsAt)}`,
          body: visit.venue,
          href: companyHref(visit.company),
          entityType: 'visit',
          entity: String(visit._id),
        },
      }));
    }
  },
};

export const REMINDER_RULES: readonly ReminderRule[] = [
  sessionRule('1h', 0, 75 * MINUTE),
  sessionRule('24h', 2 * HOUR, 26 * HOUR),
  taskRule,
  compRule,
  roundRule,
  visitRule,
  ...HELP_RULES,
  ...PRACTICE_RULES,
  LESSON_TIME,
];

export const runReminders = (now = new Date(), rules: readonly ReminderRule[] = REMINDER_RULES) => sendReminders(now, rules);
