import { Types } from 'mongoose';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { MODERATOR_ROLES, REPORT_REASON_META, STAFF_ROLES } from '@campus/core/constants';
import { membershipAt, membersOf } from '@campus/core/membership/access';
import { changeMembership } from '@campus/core/membership/service';
import Report, { type IReport, type ReportTarget, type Resolution } from '@campus/core/models/Report';
import User from '@campus/core/models/User';
import { tellBack, tellHidden, type Hideable } from '@campus/core/moderation/hidings';
import { notify } from '@campus/core/notifications';
import { REPORT_TARGETS } from './targets';

/** Moderators and staff are removed by an admin, not by each other. */
async function assertMaySuspend(actor: Actor, report: IReport, note: string): Promise<void> {
  if (report.targetType !== 'user') throw ApiError.badRequest('Only a report about a person can end in a suspension.');
  if (!note) throw ApiError.unprocessable('Some fields need fixing.', { note: 'Say why. A suspension without a recorded reason cannot be reviewed.' });
  if (String(report.target) === actor.id) throw ApiError.badRequest('You cannot suspend yourself.');
  const person = await User.findOne({ _id: report.target, ...membersOf(actor.campus) }).select('campus batch portal course department years year senior role memberships').lean();
  const subject = person && membershipAt(person, actor.campus);
  if (!subject) throw ApiError.notFound('That account no longer exists.');
  const isPrivileged = MODERATOR_ROLES.includes(subject.role) || STAFF_ROLES.includes(subject.role);
  if (isPrivileged && actor.role !== 'admin') throw ApiError.forbidden('Only an admin can suspend a moderator or staff account.');
}

interface Rule {
  status: Exclude<IReport['status'], 'open'>;
  /** Refuses what may not be done, before anything is. */
  check?(actor: Actor, report: IReport, note: string): Promise<void> | void;
  act(actor: Actor, report: IReport, note: string, message: string): Promise<unknown>;
  /** What each of the people who reported it is told. */
  told: string;
}

/** What each decision does. A new one is a new entry. */
const RULES: Record<Resolution, Rule> = {
  hide_content: {
    status: 'actioned',
    check: (_actor, { targetType }) => {
      if (!REPORT_TARGETS[targetType].hide) throw ApiError.badRequest('There is nothing here to hide.');
    },
    async act(actor, report, note, message) {
      // Hidden, never deleted: a decision has to remain reviewable, including when it was the wrong one.
      await REPORT_TARGETS[report.targetType].hide?.(report, { hiddenAt: new Date(), hiddenBy: actor.id, hiddenReason: `${report.reason}: ${note}`.slice(0, 500) });
      await recordAudit({ actor, action: 'content.hidden', target: { type: report.targetType, id: String(report.target) }, detail: { reason: report.reason, note, report: String(report._id) } });
      const { written, show } = REPORT_TARGETS[report.targetType];
      const author = await written?.by(report);
      if (!written || !author) return;
      await tellHidden({
        campus: report.campus, app: 'student', kind: report.targetType, target: report.target, parent: report.parent, ref: report._id, author, by: actor,
        thing: written.thing, anonymous: written.anonymous, reason: REPORT_REASON_META[report.reason].label, message, final: !show,
      });
    },
    told: 'The content has been taken down. Thanks for flagging it.',
  },
  suspend_user: {
    status: 'actioned',
    check: assertMaySuspend,
    async act(actor, report, note) {
      // Takes effect on their very next request, which reads the membership again.
      await changeMembership(String(report.target), actor.campus, { suspendedAt: new Date(), suspendedBy: new Types.ObjectId(actor.id), suspensionReason: note.slice(0, 500) });
      await recordAudit({ actor, action: 'user.suspended', target: { type: 'user', id: String(report.target) }, detail: { reason: note, report: String(report._id) } });
    },
    told: 'A moderator reviewed it and has acted on the account. Thanks for flagging it.',
  },
  dismiss: {
    status: 'dismissed',
    act: async (_actor, report) => REPORT_TARGETS[report.targetType].hold?.(report, false),
    told: 'A moderator reviewed it and left things as they are.',
  },
};

const find = async (actor: Actor, id: string): Promise<IReport> => {
  const report = await Report.findOne({ _id: id, campus: actor.campus }).lean<IReport>();
  if (!report) throw ApiError.notFound('That report does not exist.');
  return report;
};

/** Settles one report, and with it every other open one about the same thing. */
export async function decide(actor: Actor, id: string, decision: Resolution, note: string, message = '') {
  const report = await find(actor, id);
  if (report.status !== 'open') throw ApiError.conflict('Another moderator has already decided this.');
  const { status, check, act, told } = RULES[decision];
  await check?.(actor, report, note);

  // Taken first, so that of two moderators deciding at once only one goes ahead.
  const resolved = { status, decision, resolvedBy: actor.id, resolvedAt: new Date(), resolutionNote: note };
  const taken = await Report.updateOne({ _id: report._id, status: 'open' }, { $set: resolved });
  if (taken.modifiedCount === 0) throw ApiError.conflict('Another moderator has already decided this.');
  try {
    await act(actor, report, note, message);
  } catch (error) {
    await Report.updateOne({ _id: report._id }, { $set: { status: 'open', resolutionNote: '' }, $unset: { decision: 1, resolvedBy: 1, resolvedAt: 1 } });
    throw error;
  }

  const same = { target: report.target, campus: report.campus, status: 'open' as const };
  const others = await Report.find(same).select('reporter').lean();
  if (others.length) await Report.updateMany({ _id: { $in: others.map(({ _id }) => _id) }, ...same }, { $set: { ...resolved, settledWith: report._id } });
  await recordAudit({ actor, action: 'report.resolved', target: { type: 'report', id: String(report._id) }, detail: { resolution: decision, targetType: report.targetType, ...(others.length ? { reports: others.length + 1 } : {}) } });
  await Promise.all([report, ...others].map(({ reporter }) => notify({ user: reporter, kind: 'moderation_action', title: 'Your report was reviewed', body: told, href: '/feed' })));
  return { _id: String(report._id), status, closed: others.length + 1 };
}

/** Whether something a moderator hid can be seen again by undoing it. */
export const canPutBack = (report: Pick<IReport, 'targetType' | 'status' | 'undoneAt'>, hidden: boolean): boolean =>
  hidden && report.status === 'actioned' && !report.undoneAt && Boolean(REPORT_TARGETS[report.targetType].show);

/** Puts back what was hidden. More reports do not take it away again: a moderator has looked, twice. */
export async function putBack(actor: Actor, id: string, note: string) {
  const report = await find(actor, id);
  const kind = REPORT_TARGETS[report.targetType];
  const preview = await kind.preview(report);
  if (!preview) throw ApiError.notFound('Whoever wrote it has deleted it since.');
  if (!canPutBack(report, !preview.available)) throw ApiError.conflict('There is nothing here to put back.');
  await kind.show?.(report);
  await Report.updateOne({ _id: report._id }, { $set: { undoneAt: new Date(), undoneBy: actor.id } });
  await tellBack(actor, { app: 'student', target: report.target });
  await recordAudit({ actor, action: 'content.restored', target: { type: report.targetType, id: String(report.target) }, detail: { note, report: String(report._id) } });
  return { _id: String(report._id), status: report.status, closed: 0 };
}

/** What the student app can hide, for telling whoever wrote it and for second looks. */
export const HIDEABLE: Hideable = {
  app: 'student',
  textOf: async ({ kind, target, parent, campus }) => (await REPORT_TARGETS[kind as ReportTarget].preview({ target, parent, campus }))?.text ?? null,
  putBack: (by, { ref }) => putBack(by, String(ref), 'Asked for a second look'),
};
