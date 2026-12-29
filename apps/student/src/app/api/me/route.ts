import { route, ok } from '@campus/core/api/handler';
import { carryName } from '@campus/core/account/rename';
import { ApiError } from '@campus/core/api/errors';
import { aiConfigured } from '@/lib/ai';
import { updateProfileSchema } from '@/lib/validation';
import { recordCheckIn } from '@/lib/gamification';
import { unreadMessageCount } from '@campus/core/messaging/conversations';
import { unreadCount } from '@campus/core/notifications';
import { instituteFor } from '@campus/core/institutes/directory';
import { mayAsk } from '@campus/core/mentoring/find';
import { helpGivenBy } from '@campus/core/reputation/help';
import User, { averageRating } from '@campus/core/models/User';
import { analyticsEnabled, track } from '@campus/core/analytics/track';
import { collegesOf } from '@campus/core/membership/colleges';
import { changeMembership, type MembershipChange } from '@campus/core/membership/service';
import { assertOffered, portalsAt } from '@campus/core/portals/offered';
import { place } from '@campus/core/portals/studies';
import { refreshPlace } from '@campus/core/league/week';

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

  const [user, unread, unreadMessages, institute, help] = await Promise.all([
    User.findById(actor.id)
      .select(
        'name email image campus batch portal course department years year senior role memberships bio specializations mentorProfile ' +
          'points karma streak longestStreak badges mentorRating menteeRating ' +
          'sessionsHosted sessionsAttended leaderboardOptIn practiceAt notificationPrefs ' +
          'honorCodeAcceptedAt aiAllowedAt onboardedAt createdAt analyticsOptOut'
      )
      .lean(),
    unreadCount(actor.id),
    unreadMessageCount(actor.id),
    instituteFor(actor.campus),
    helpGivenBy(actor.campus, [actor.id]),
  ]);

  if (!user) throw ApiError.notFound('Your account could not be loaded.');

  return ok({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      image: user.image ?? '',
      campus: actor.campusName ?? actor.campus,
      portals: portalsAt(institute),
      batch: actor.batch,
      portal: actor.portal,
      course: actor.course,
      department: actor.department,
      years: actor.years,
      year: actor.year,
      senior: actor.senior,
      role: actor.role,
      colleges: await collegesOf(user, actor),
      isOperator: Boolean(actor.isOperator),
      bio: user.bio ?? '',
      specializations: user.specializations ?? [],
      mentorProfile: user.mentorProfile,
      canMentor: actor.canMentor,
      // Once the college's alumni app is open, referrals are posted there.
      canPostReferrals: actor.canPostReferrals && !institute.apps.alumni,
      referralsMoved: institute.apps.alumni,
      canAskAlumni: institute.apps.alumni && mayAsk(actor.role),
      help: help.get(actor.id)!,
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
      practiceAt: user.practiceAt ?? null,
      notificationPrefs: user.notificationPrefs,
      honorCodeAcceptedAt: user.honorCodeAcceptedAt ?? null,
      aiAllowed: Boolean(user.aiAllowedAt),
      aiAvailable: aiConfigured,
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
    if (body.bio !== undefined) update.bio = body.bio;
    if (body.specializations !== undefined) update.specializations = body.specializations;
    if (body.leaderboardOptIn !== undefined) update.leaderboardOptIn = body.leaderboardOptIn;
    if (body.practiceAt !== undefined) update.practiceAt = body.practiceAt;

    if (body.analyticsOptOut !== undefined) update.analyticsOptOut = body.analyticsOptOut;

    // Dot-paths so a partial update does not clobber sibling keys.
    for (const [key, value] of Object.entries(body.notificationPrefs ?? {})) {
      update[`notificationPrefs.${key}`] = value;
    }

    /*
     * What someone studies comes from the registration form, or — for single sign-on,
     * where the provider cannot know them — from onboarding. They are fixed
     * once onboarding is done: year decides whether someone can host mocks, so
     * it must not be a setting anyone can flip later. The only role change
     * allowed here is between student and the basic mentor role.
     */
    if (body.studies) {
      const current = await User.findById(actor.id).select('onboardedAt').lean();
      if (current?.onboardedAt) {
        throw ApiError.forbidden('Your course and year are set at sign-up. Ask a campus admin to correct them.');
      }
      assertOffered(await instituteFor(actor.campus), body.studies.portal, actor.portal);
      const placed = place(body.studies);
      // Alumni finished when they finished, whatever year their course has got to now.
      Object.assign(standing, actor.role === 'alumni' ? { ...placed, year: placed.years, senior: true, batch: actor.batch } : placed);
      if (actor.role === 'student' && placed.senior) standing.role = 'mentor';
      if (actor.role === 'mentor' && !placed.senior) standing.role = 'student';
    }

    if (body.mentorProfile) {
      // Includes a senior confirming their year in this same request.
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
    if (body.name !== undefined) await carryName(actor.id, body.name);
    if (body.leaderboardOptIn !== undefined) await refreshPlace(actor.id);
    if (firstTime) await track(actor.id, { name: 'onboarding_finished', props: {} });

    return ok({ user });
  }
);

export { deleteMe as DELETE } from '@campus/core/routes/me-account';
