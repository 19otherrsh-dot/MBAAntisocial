import { membersOf, membershipAt } from '@campus/core/membership/access';
import { changeMembership } from '@campus/core/membership/service';
import { Types } from 'mongoose';
import { route, ok, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { createReportSchema, resolveReportSchema } from '@/lib/validation';
import { notify } from '@campus/core/notifications';
import { recordAudit } from '@campus/core/audit';
import Report from '@campus/core/models/Report';
import User from '@campus/core/models/User';
import { REPORT_TARGETS, type Preview } from '@/lib/moderation/targets';
import { MODERATOR_ROLES, STAFF_ROLES } from '@campus/core/constants';

/**
 * Reporting and the moderator queue (§11).
 *
 * This exists in the first release rather than alongside a later anonymity
 * feature, because "add moderation tooling before shipping anonymity" only
 * works if the tooling is already there when the pressure to ship arrives.
 */

/** Files a report. Any signed-in user, one report per target. */
export const POST = route({ body: createReportSchema, rateLimit: 'report' }, async ({ actor, body }) => {
  try {
    const report = await Report.create({
      reporter: actor.id,
      campus: actor.campus,
      targetType: body.targetType,
      target: body.target ?? new Types.ObjectId(),
      excerpt: body.targetType === 'ai' ? body.excerpt : undefined,
      parent: body.parent,
      reason: body.reason,
      detail: body.detail,
    });

    return created({ report: { _id: String(report._id), status: report.status } });
  } catch (error) {
    // The unique (reporter, target) index makes a repeat filing a no-op rather
    // than a way to inflate the queue against someone.
    if (isDuplicateKey(error)) {
      return ok({ report: null, alreadyReported: true });
    }
    throw error;
  }
});

/** The moderator queue. */
export const GET = route({ requireModerator: true }, async ({ actor }) => {
  const reports = await Report.find({ campus: actor.campus, status: 'open' })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('reporter', 'name image')
    .lean();

  /*
   * Each report carries the thing it is about. The queue used to show only the
   * reason and who filed it, so a moderator was choosing between "hide" and
   * "dismiss" without ever seeing the content in question.
   */
  const previews = await Promise.all(reports.map(async (report) => (await REPORT_TARGETS[report.targetType].preview(report)) ?? GONE));

  return ok({
    reports: reports.map((r, index) => ({ ...r, _id: String(r._id), preview: previews[index] })),
  });
});

const GONE: Preview = { subject: '', text: 'This content no longer exists.', available: false };

/** Resolves a report, optionally hiding the reported content. */
export const PATCH = route(
  { body: resolveReportSchema, requireModerator: true, rateLimit: 'write' },
  async ({ actor, body }) => {
    const report = await Report.findOne({ _id: body.reportId, campus: actor.campus });
    if (!report) throw ApiError.notFound('That report does not exist.');
    if (report.status !== 'open') throw ApiError.conflict('That report is already resolved.');

    if (body.resolution === 'hide_content') {
      /*
       * Content is hidden, never deleted. A moderation decision has to remain
       * reviewable — including when it was the wrong call.
       */
      await REPORT_TARGETS[report.targetType].hide?.(report, { hiddenAt: new Date(), hiddenBy: actor.id, hiddenReason: `${report.reason}: ${body.note}`.slice(0, 500) });
    }

    if (body.resolution === 'suspend_user') {
      if (report.targetType !== 'user') {
        throw ApiError.badRequest('Only a report about a person can end in a suspension.');
      }
      if (!body.note) {
        throw ApiError.unprocessable('Some fields need fixing.', {
          note: 'Say why. A suspension without a recorded reason cannot be reviewed.',
        });
      }
      if (String(report.target) === actor.id) {
        throw ApiError.badRequest('You cannot suspend yourself.');
      }

      const subject = await User.findOne({ _id: report.target, ...membersOf(actor.campus) })
        .select('campus batch portal course department years year senior role memberships')
        .lean()
        .then((person) => person && membershipAt(person, actor.campus));
      if (!subject) throw ApiError.notFound('That account no longer exists.');

      // Moderators and staff are removed by an admin, not by each other.
      const isPrivileged =
        MODERATOR_ROLES.includes(subject.role) || STAFF_ROLES.includes(subject.role);
      if (isPrivileged && actor.role !== 'admin') {
        throw ApiError.forbidden('Only an admin can suspend a moderator or staff account.');
      }

      /*
       * Takes effect on the very next request: `route()` reads the membership
       * from the database each time rather than trusting a thirty-day token.
       */
      await changeMembership(String(report.target), actor.campus, {
        suspendedAt: new Date(),
        suspendedBy: new Types.ObjectId(actor.id),
        suspensionReason: body.note.slice(0, 500),
      });
    }

    report.status = body.resolution === 'dismiss' ? 'dismissed' : 'actioned';

    const auditActor = { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role };
    if (body.resolution === 'hide_content') {
      await recordAudit({
        actor: auditActor,
        action: 'content.hidden',
        target: { type: report.targetType, id: String(report.target) },
        detail: { reason: report.reason, note: body.note, report: String(report._id) },
      });
    }
    if (body.resolution === 'suspend_user') {
      await recordAudit({
        actor: auditActor,
        action: 'user.suspended',
        target: { type: 'user', id: String(report.target) },
        detail: { reason: body.note, report: String(report._id) },
      });
    }
    await recordAudit({
      actor: auditActor,
      action: 'report.resolved',
      target: { type: 'report', id: String(report._id) },
      detail: { resolution: body.resolution, targetType: report.targetType },
    });
    report.resolvedBy = actor.id as never;
    report.resolvedAt = new Date();
    report.resolutionNote = body.note;
    await report.save();

    await notify({
      user: report.reporter,
      kind: 'moderation_action',
      title: 'Your report was reviewed',
      body:
        body.resolution === 'suspend_user'
          ? 'A moderator reviewed it and has acted on the account. Thanks for flagging it.'
          : report.status === 'actioned'
          ? 'The content has been removed from your campus. Thanks for flagging it.'
          : 'A moderator reviewed it and left the content up.',
      href: '/feed',
    });

    return ok({ report: { _id: String(report._id), status: report.status } });
  }
);

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}
