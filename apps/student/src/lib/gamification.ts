import { activeAnywhere, membersOf, seenFrom } from '@campus/core/membership/access';
import { openTo } from '@campus/core/institutes/demo';
import { instituteNames } from '@campus/core/institutes/directory';
import { Types, type QueryFilter } from 'mongoose';
import User, { type IUser } from '@campus/core/models/User';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import { notify } from '@campus/core/notifications';
import {
  POINT_RULES,
  STREAK_MILESTONES,
  STREAK_GRACE_DAYS,
  MAX_STREAK_SHIELDS,
  BADGE_BY_ID,
  type PointAction,
} from '@campus/core/constants';

import { dayKey, daysBetween } from '@campus/core/time';
import { track } from '@campus/core/analytics/track';
import { addToWeek } from '@campus/core/league/week';

export { dayKey };

export type StreakStep = 'same_day' | 'advance' | 'grace' | 'shield' | 'reset';

/**
 * What a check-in does to a streak, given the day of the previous one.
 *
 * Pure, so the rule is testable without a database. Consecutive days advance.
 * One missed day is forgiven by the grace day. Missed days beyond that are
 * covered by streak shields, one each, if there are enough; otherwise the
 * streak starts again from one. A held streak does not advance — showing up
 * is what advances it.
 */
export function nextStreak(
  current: number,
  lastDay: string | null,
  today: string,
  shields = 0
): { streak: number; step: StreakStep; shieldsUsed: number } {
  if (lastDay === today) return { streak: current, step: 'same_day', shieldsUsed: 0 };
  const gap = lastDay ? daysBetween(lastDay, today) : Infinity;
  if (gap === 1) return { streak: current + 1, step: 'advance', shieldsUsed: 0 };
  const missed = gap - 1;
  if (missed <= STREAK_GRACE_DAYS) return { streak: current, step: 'grace', shieldsUsed: 0 };
  const needed = missed - STREAK_GRACE_DAYS;
  if (Number.isFinite(needed) && current > 0 && needed <= shields) {
    return { streak: current, step: 'shield', shieldsUsed: needed };
  }
  return { streak: 1, step: 'reset', shieldsUsed: 0 };
}

/**
 * A stable ledger entity for "reached an N-day streak".
 *
 * The ledger's unique (user, action, entity) index is what makes an award pay
 * once. A milestone has no document of its own to key on, so it gets a
 * deterministic id derived from N — which makes each milestone payable exactly
 * once per person, ever, rather than every time a streak happens to pass it.
 */
export function milestoneEntity(milestone: number): Types.ObjectId {
  return new Types.ObjectId(milestone.toString(16).padStart(24, '0'));
}

export interface AwardOptions {
  entityType?: string;
  entity?: Types.ObjectId | string;
  /**
   * For reward actions whose size varies (quests, the chest, path steps): the
   * amount to credit. Ignored for fixed-rate actions, so a caller cannot inflate
   * an ordinary award.
   */
  amount?: number;
}

export interface AwardResult {
  awarded: boolean;
  amount: number;
  track: 'points' | 'karma';
  /** Why nothing was awarded, when `awarded` is false. */
  reason?: 'daily_cap' | 'duplicate';
}

/** Credits for something another person did; they say nothing about this person's own use. */
const RECEIVED: ReadonlySet<PointAction> = new Set(['resource_upvoted', 'question_upvoted', 'answer_marked_useful']);

/**
 * Credits a user under `action`, writing the ledger entry and bumping the
 * matching total.
 *
 * Two abuse guards, both enforced here rather than at call sites:
 *
 * 1. Daily caps — a user cannot farm an action by repeating it all afternoon.
 * 2. Per-entity uniqueness — the unique index on (user, action, entity) makes a
 *    duplicate award a no-op, so the old book/cancel/re-book loop that paid out
 *    every time is closed. A duplicate-key error is the expected path, not a bug.
 *
 * Never throws for a refused award; callers should not have to care.
 */
export async function award(
  userId: string,
  action: PointAction,
  options: AwardOptions = {}
): Promise<AwardResult> {
  const rule = POINT_RULES[action];
  const amount = rule.points === 0 && options.amount ? Math.max(0, Math.round(options.amount)) : rule.points;
  const today = dayKey();

  if (rule.dailyCap !== null) {
    const usedToday = await LedgerEntry.countDocuments({ user: userId, action, day: today });
    if (usedToday >= rule.dailyCap) {
      return { awarded: false, amount: 0, track: rule.track, reason: 'daily_cap' };
    }
  }

  try {
    await LedgerEntry.create({
      user: userId,
      action,
      track: rule.track,
      amount,
      entityType: options.entityType,
      entity: options.entity,
      day: today,
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      return { awarded: false, amount: 0, track: rule.track, reason: 'duplicate' };
    }
    throw error;
  }

  if (amount > 0) await Promise.all([User.updateOne({ _id: userId }, { $inc: { [rule.track]: amount } }), addToWeek(userId, amount)]);

  if (!RECEIVED.has(action)) await track(userId, { name: 'action_done', props: { action } });

  return { awarded: true, amount, track: rule.track };
}

/** Reverses a previously granted award, e.g. when an upvote is withdrawn. */
export async function revoke(
  userId: string,
  action: PointAction,
  entity: Types.ObjectId | string
): Promise<void> {
  const entry = await LedgerEntry.findOneAndDelete({ user: userId, action, entity });
  if (!entry) return;
  // `$max` floors the result at zero so a total can never go negative.
  await Promise.all([
    User.updateOne({ _id: userId }, [{ $set: { [entry.track]: { $max: [0, { $subtract: [{ $ifNull: [`$${entry.track}`, 0] }, entry.amount] }] } } }], { updatePipeline: true }),
    addToWeek(userId, -entry.amount, entry.createdAt),
  ]);
}

export interface StreakResult {
  streak: number;
  longestStreak: number;
  /** False when the user already checked in today. */
  isNewDay: boolean;
  /** Set when this check-in crossed a milestone. */
  milestone?: number;
  /** True when a missed day was forgiven rather than resetting the streak. */
  graceUsed: boolean;
  /** Shields spent to keep the streak alive across missed days. */
  shieldsUsed: number;
}

/**
 * Records a daily check-in and advances the streak.
 *
 * A single missed day is forgiven (`STREAK_GRACE_DAYS`). §16 rules out
 * guilt-based streak mechanics, and a streak that shatters the first time
 * someone has a bad week is exactly that — it punishes the users under the most
 * pressure. Grace keeps the habit signal without the cliff.
 */
export async function recordCheckIn(userId: string): Promise<StreakResult> {
  const user = await User.findById(userId).select(
    'streak longestStreak lastCheckInAt badges name streakShields'
  );
  if (!user) throw new Error(`User ${userId} not found`);

  const today = dayKey();
  const last = user.lastCheckInAt ? dayKey(user.lastCheckInAt) : null;
  const { streak, step, shieldsUsed } = nextStreak(user.streak, last, today, user.streakShields ?? 0);

  if (step === 'same_day') {
    return {
      streak: user.streak,
      longestStreak: user.longestStreak,
      isNewDay: false,
      graceUsed: false,
      shieldsUsed: 0,
    };
  }

  const graceUsed = step === 'grace';
  const longestStreak = Math.max(user.longestStreak, streak);

  await User.updateOne(
    { _id: userId },
    {
      $set: { streak, longestStreak, lastCheckInAt: new Date() },
      ...(shieldsUsed > 0 ? { $inc: { streakShields: -shieldsUsed } } : {}),
    }
  );

  await award(userId, 'daily_check_in');

  /*
   * A milestone is reached by *advancing* onto it. A grace day holds the streak
   * where it was, so without this guard, checking in every other day while
   * sitting on a milestone paid the bonus out again each time — worth more than
   * actually showing up daily.
   */
  let milestone: number | undefined;
  if (step === 'advance' && (STREAK_MILESTONES as readonly number[]).includes(streak)) {
    const result = await award(userId, 'streak_milestone', {
      entityType: 'streak',
      entity: milestoneEntity(streak),
    });
    // Announced only the first time; climbing back to the same number after a
    // reset is not news.
    if (result.awarded) {
      milestone = streak;
      // A shield for reaching it, up to the cap. Earned, never bought.
      await User.updateOne(
        { _id: userId, streakShields: { $lt: MAX_STREAK_SHIELDS } },
        { $inc: { streakShields: 1 } }
      );
    }
    if (streak >= 30) await grantBadge(userId, 'streak_30');
  }

  return { streak, longestStreak, isNewDay: true, milestone, graceUsed, shieldsUsed };
}

/** Adds a badge if the user does not already hold it, and notifies them once. */
export async function grantBadge(userId: string, badgeId: string): Promise<boolean> {
  const badge = BADGE_BY_ID.get(badgeId);
  if (!badge) return false;

  const result = await User.updateOne(
    { _id: userId, badges: { $ne: badgeId } },
    { $addToSet: { badges: badgeId } }
  );

  if (result.modifiedCount === 0) return false;

  await notify({
    user: userId,
    kind: 'badge_earned',
    title: `Badge earned — ${badge.label}`,
    body: badge.description,
    href: '/profile',
  });

  return true;
}

/**
 * Re-evaluates contribution badges after a hosting or sharing milestone.
 * Cheap enough to call on the relevant write paths; nothing here fans out.
 */
export async function evaluateContributionBadges(userId: string): Promise<void> {
  const user = await User.findById(userId).select('sessionsHosted badges').lean();
  if (!user) return;

  if (user.sessionsHosted >= 1) await grantBadge(userId, 'first_mock');
  if (user.sessionsHosted >= 5) await grantBadge(userId, 'mocks_hosted_5');
  if (user.sessionsHosted >= 25) await grantBadge(userId, 'mocks_hosted_25');
}

export interface LeaderboardRow {
  _id: string;
  name: string;
  image: string;
  course: string;
  year: number;
  points: number;
  karma: number;
  streak: number;
  badges: string[];
  campus?: string;
}

/** Who can be on a board: one college's people, or everyone's that this college may meet. */
export const onTheBoard = async ({ campus, everywhere = false }: { campus: string; everywhere?: boolean }) =>
  everywhere ? activeAnywhere(await openTo(campus)) : membersOf(campus, { active: true });

/**
 * Campus leaderboard, restricted to users who opted in (§6.3).
 *
 * Opt-in is enforced in the query rather than filtered in the UI, so someone
 * who never opted in is not merely hidden — they are not in the result at all.
 */
export async function getLeaderboard(
  where: { campus: string; everywhere?: boolean },
  track: 'points' | 'karma' = 'karma',
  limit = 25
): Promise<LeaderboardRow[]> {
  const filter: QueryFilter<IUser> = {
    leaderboardOptIn: true,
    ...(await onTheBoard(where)),
  };

  const rows = await User.find(filter)
    .sort({ [track]: -1, name: 1 })
    .limit(limit)
    .select('name image course year points karma streak badges campus memberships')
    .lean();

  const nameOf = await instituteNames();
  return rows.map((person) => seenFrom(where.everywhere ? null : where.campus, person)).map((row) => ({
    _id: row._id.toString(),
    name: row.name,
    image: row.image ?? '',
    course: row.course ?? '',
    year: row.year,
    points: row.points,
    karma: row.karma,
    streak: row.streak,
    badges: row.badges ?? [],
    campus: nameOf(row.campus),
  }));
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}
