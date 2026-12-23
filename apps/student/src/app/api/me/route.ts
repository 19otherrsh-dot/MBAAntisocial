import { z } from 'zod';
import { route, ok } from '@campus/core/api/handler';
import { deleteAccount } from '@campus/core/account/lifecycle';
import { recordAudit } from '@campus/core/audit';
import { ApiError } from '@campus/core/api/errors';
import { updateProfileSchema } from '@/lib/validation';
import { recordCheckIn } from '@/lib/gamification';
import { unreadCount } from '@campus/core/notifications';
import User, { averageRating } from '@campus/core/models/User';
import Message from '@campus/core/models/Message';
import { analyticsEnabled, track } from '@campus/core/analytics/track';
import { CURRENT_APP, mayUse } from '@campus/core/apps';
import { defaultInstitute, institutes } from '@campus/core/institutes/directory';
import { membershipsOf, type WithMemberships } from '@campus/core/membership/access';
import { changeMembership, type MembershipChange } from '@campus/core/membership/service';

/** Every college the person can switch to, for the menu. */
async function collegesOf(user: WithMemberships, actor: { membershipId?: string }) {
  const known = new Map((await institutes.list()).map((institute) => [institute.key, institute]));
  const collegeOf = (campus: string) => known.get(campus) ?? defaultInstitute(campus);
  return membershipsOf(user)
    .filter((membership) => !membership.suspendedAt && mayUse(CURRENT_APP, collegeOf(membership.campus), membership))
    .map((membership) => ({
      id: String(membership._id),
      name: collegeOf(membership.campus).name,
      role: membership.role,
      active: String(membership._id) === actor.membershipId,
    }));
}

/**
 * The live view of the signed-in user.
 *
 * Points, karma, and streak are served here rather than from the session token.
 * A JWT is only reissued at sign-in, so any counter embedded in it would show
 * whatever it was the day the user logged in and never move.
 *
 * Reading this endpoint also records the daily check-in, which is the natural
 * trigger: opening the app is the action a streak is meant to measure.
 */
export const GET = route({}, async ({ actor }) => {
  const checkIn = await recordCheckIn(actor.id);

  const [user, unread, unreadMessages] = await Promise.all([
    User.findById(actor.id)
      .select(
        'name email image campus batch year role memberships bio specializations mentorProfile ' +
          'points karma streak longestStreak badges mentorRating menteeRating ' +
          'sessionsHosted sessionsAttended leaderboardOptIn notificationPrefs ' +
          'honorCodeAcceptedAt onboardedAt createdAt analyticsOptOut'
      )
      .lean(),
    unreadCount(actor.id),
    Message.countDocuments({ receiver: actor.id, read: false }),
  ]);

  if (!user) throw ApiError.notFound('Your account could not be loaded.');

  return ok({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      image: user.image ?? '',
      campus: actor.campusName ?? actor.campus,
      batch: actor.batch,
      year: actor.year,
      role: actor.role,
      colleges: await collegesOf(user, actor),
      isOperator: Boolean(actor.isOperator),
      bio: user.bio ?? '',
      specializations: user.specializations ?? [],
      mentorProfile: user.mentorProfile,
      canMentor: actor.canMentor,
      canPostReferrals: actor.canPostReferrals,
      analyticsAvailable: analyticsEnabled,
      analyticsOptOut: user.analyticsOptOut ?? false,
      points: user.points,
      karma: user.karma,
      streak: user.streak,
      longestStreak: user.longestStreak,
      badges: user.badges ?? [],
      mentorRating: averageRating(user.mentorRating),
      mentorRatingCount: user.mentorRating?.count ?? 0,
      menteeRating: averageRating(user.menteeRating),
      menteeRatingCount: user.menteeRating?.count ?? 0,
      sessionsHosted: user.sessionsHosted,
      sessionsAttended: user.sessionsAttended,
      leaderboardOptIn: user.leaderboardOptIn,
      notificationPrefs: user.notificationPrefs,
      honorCodeAcceptedAt: user.honorCodeAcceptedAt ?? null,
      onboardedAt: user.onboardedAt ?? null,
      joinedAt: user.createdAt,
    },
    unreadNotifications: unread,
    unreadMessages,
    checkIn: {
      streak: checkIn.streak,
      isNewDay: checkIn.isNewDay,
      milestone: checkIn.milestone ?? null,
      graceUsed: checkIn.graceUsed,
    },
  });
});

/** Profile and preference updates. */
export const PATCH = route(
  { body: updateProfileSchema, rateLimit: 'write' },
  async ({ actor, body }) => {
    const update: Record<string, unknown> = {};
    const standing: MembershipChange = {};

    if (body.name !== undefined) update.name = body.name;
    if (body.image !== undefined) update.image = body.image;
    if (body.bio !== undefined) update.bio = body.bio;
    if (body.specializations !== undefined) update.specializations = body.specializations;
    if (body.leaderboardOptIn !== undefined) update.leaderboardOptIn = body.leaderboardOptIn;

    if (body.analyticsOptOut !== undefined) update.analyticsOptOut = body.analyticsOptOut;

    // Dot-paths so a partial update does not clobber sibling keys.
    for (const [key, value] of Object.entries(body.notificationPrefs ?? {})) {
      update[`notificationPrefs.${key}`] = value;
    }

    /*
     * Year and batch come from the registration form, or — for single sign-on,
     * where the provider cannot know them — from onboarding. They are fixed
     * once onboarding is done: year decides whether someone can host mocks, so
     * it must not be a setting anyone can flip later. The only role change
     * allowed here is between student and the basic mentor role.
     */
    if (body.year !== undefined || body.batch !== undefined) {
      const current = await User.findById(actor.id).select('onboardedAt').lean();
      if (current?.onboardedAt) {
        throw ApiError.forbidden('Year and batch are set at sign-up. Ask a campus admin to correct them.');
      }
      if (body.batch !== undefined) standing.batch = body.batch;
      if (body.year !== undefined) {
        standing.year = body.year;
        if (actor.role === 'student' && body.year === 2) standing.role = 'mentor';
        if (actor.role === 'mentor' && body.year === 1) standing.role = 'student';
      }
    }

    if (body.mentorProfile) {
      // Includes a second-year confirming their year in this same request.
      if (!actor.canMentor && standing.role !== 'mentor') {
        throw ApiError.forbidden('Only seniors and alumni can offer sessions.');
      }
      for (const [key, value] of Object.entries(body.mentorProfile)) {
        update[`mentorProfile.${key}`] = value;
      }
    }

    if (Object.keys(update).length + Object.keys(standing).length === 0 && !body.markOnboarded) {
      throw ApiError.badRequest('Nothing to update.');
    }

    if (Object.keys(standing).length > 0) await changeMembership(actor.id, actor.campus, standing);

    const firstTime = !(await User.exists({ _id: actor.id, onboardedAt: { $exists: true } }));
    update.onboardedAt = new Date();

    const user = await User.findByIdAndUpdate(
      actor.id,
      { $set: update },
      { new: true, runValidators: true }
    )
      .select('name bio specializations mentorProfile leaderboardOptIn notificationPrefs onboardedAt')
      .lean();

    if (!user) throw ApiError.notFound('Your account could not be loaded.');
    if (firstTime) await track(actor.id, { name: 'onboarding_finished', props: {} });

    return ok({ user });
  }
);

const deleteSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm.'),
  confirm: z.literal('DELETE', { message: 'Type DELETE to confirm.' }),
});

/**
 * Deletes the caller's account. Needs the password, so an unattended laptop
 * or a stolen session cannot do it.
 */
export const DELETE = route({ body: deleteSchema, rateLimit: 'account' }, async ({ actor, body }) => {
  const user = await User.findById(actor.id).select('+password');
  if (!user || !(await user.comparePassword(body.password))) {
    throw ApiError.unprocessable('Some fields need fixing.', { password: 'That password is not right.' });
  }
  await deleteAccount(actor.id);
  // Recorded without the person's name: the account is gone, the fact that it
  // was deleted (and when) is what the institute may need to show.
  await recordAudit({
    actor: { id: actor.id, campus: actor.campus, role: actor.role },
    action: 'account.deleted',
    target: { type: 'user', id: actor.id },
  });
  return ok({ deleted: true });
});
