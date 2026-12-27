import type { Chore } from '../jobs/chores';
import User, { type Membership } from '../models/User';
import { isSenior, LONGEST_COURSE, yearNow } from '../portals/studies';
import { changeMembership, type MembershipChange } from './service';
import { inParallel } from '../batches';

/** Everyone on a course. Alumni and staff are in no year. */
const STUDYING = ['student', 'mentor'] as const;
/** What fits in one run. The rest go on the next. */
const AT_ONCE = 2_000;

/** What changes for someone when the college year has turned, or null when nothing does. Pure. */
export function movedUp(member: Pick<Membership, 'role' | 'batch' | 'portal' | 'years' | 'year'>, now: Date): MembershipChange | null {
  if (!STUDYING.some((role) => role === member.role)) return null;
  const year = Math.min(yearNow(member.batch, now) ?? 0, member.years ?? 0);
  if (year <= member.year) return null;
  const senior = isSenior({ portal: member.portal, years: member.years, year });
  return { year, senior, ...(senior ? { role: 'mentor' } : {}) };
}

/** Moves everyone up to the year they are now in. Safe to run at any time: it only looks for people it has not moved yet. */
export async function moveUp(now = new Date()): Promise<number> {
  const batches = (await User.distinct('memberships.batch')) as string[];
  const behind = batches.flatMap((batch) => {
    const current = yearNow(batch, now);
    if (!current || current < 2) return [];
    return Array.from({ length: LONGEST_COURSE - 1 }, (_, index) => index + 2).map((years) => ({
      memberships: { $elemMatch: { batch, years, role: { $in: STUDYING }, year: { $lt: Math.min(years, current) } } },
    }));
  });
  if (behind.length === 0) return 0;
  const people = await User.find({ $or: behind }).select('memberships').limit(AT_ONCE).lean();
  let moved = 0;
  await inParallel(people, 10, async (person) => {
    for (const membership of person.memberships) {
      const change = movedUp(membership, now);
      if (!change) continue;
      await changeMembership(String(person._id), membership.campus, change);
      moved += 1;
    }
  });
  return moved;
}

export const NEW_YEAR: Chore = { name: 'new college year', run: () => moveUp() };
