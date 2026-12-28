import User from '../models/User';
import { membersOf, type MemberCriteria } from './access';

/**
 * Those of these people who belong to the college.
 *
 * Found by who they are. Left to choose, the database may go through everyone
 * at the college to find a few, which nobody notices until a college is large.
 */
export const membersAmong = (campus: string, ids: readonly unknown[], criteria: MemberCriteria = {}) =>
  User.find({ _id: { $in: ids as string[] }, ...membersOf(campus, criteria) }).hint({ _id: 1 });
