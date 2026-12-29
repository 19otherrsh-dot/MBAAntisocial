import { MOCKS } from '@campus/core/constants';
import { membersOf } from '@campus/core/membership/access';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import User from '@campus/core/models/User';

/** People on a course here now. Alumni count as far along too, and there are far more of them than there are seniors. */
const ON_COURSE = { role: { $in: ['student', 'mentor', 'moderator'] as const } };
const THIRTY_DAYS_MS = 30 * 86_400_000;

export interface Batch {
  juniors: number;
  seniors: number;
  /** Seniors taking bookings. */
  hosting: number;
  active30d: number;
  /** Juniors who have sat a mock, a viva or a moot with a senior. */
  practised: number;
}

/** Who is studying at a college, and how far they have got, for the pages that staff and moderators read. */
export async function batchAt(campus: string, now = new Date()): Promise<Batch> {
  const [juniors, seniors, hosting, active30d, practised] = await Promise.all([
    User.countDocuments(membersOf(campus, { ...ON_COURSE, senior: false })),
    User.countDocuments(membersOf(campus, { ...ON_COURSE, senior: true })),
    User.countDocuments({ ...membersOf(campus, { ...ON_COURSE, senior: true }), 'mentorProfile.acceptingBookings': true }),
    User.countDocuments({ ...membersOf(campus, { ...ON_COURSE, active: true }), lastCheckInAt: { $gte: new Date(now.getTime() - THIRTY_DAYS_MS) } }),
    InterviewSlot.distinct('bookedBy', { campus, status: 'completed', sessionType: { $in: MOCKS } }).then((people) => User.countDocuments({ _id: { $in: people }, ...membersOf(campus, { ...ON_COURSE, senior: false }) })),
  ]);
  return { juniors, seniors, hosting, active30d, practised };
}
/** In whole percent. */
export const share = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((part / whole) * 100));
