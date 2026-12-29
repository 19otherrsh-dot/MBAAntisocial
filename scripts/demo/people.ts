import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import type { UserRole } from '@campus/core/constants';
import User from '@campus/core/models/User';
import type { PortalId } from '@campus/core/portals';
import { place } from '@campus/core/portals/studies';
import { PAIRS } from '../seed-fields';
import type { Accounts } from './accounts';
import { ago, at, Chance, DEMO, EMPLOYERS, idOf, names } from './made-up';

/** Who runs the place. Each signs in with the demo password, and sets up two-step verification once. */
export const STAFF = {
  admin: { name: 'Anita Fernandes', email: at('admin'), role: 'admin' },
  placement: { name: 'Placement Office', email: at('placement'), role: 'placement_office' },
  alumni: { name: 'Alumni Office', email: at('alumni'), role: 'alumni_office' },
} as const satisfies Record<string, { name: string; email: string; role: UserRole }>;
/** The student whose phone a visitor is shown, the senior who helps them, and the senior who looks after the feed. */
export const [NIKHIL, FARAH] = [PAIRS[0].junior, PAIRS[0].senior];
export const MODERATOR = PAIRS[1].senior;

interface Cohort { portal: PortalId; course: string; departments: readonly string[]; years: readonly number[] }
/** How many are in each year of each course. */
const COHORTS: readonly Cohort[] = [
  { portal: 'engineering', course: 'B.Tech', departments: ['Computer science', 'Electronics and communication', 'Mechanical', 'Civil'], years: [32, 31, 29, 27] },
  { portal: 'management', course: 'MBA', departments: ['Finance', 'Marketing', 'Operations'], years: [26, 24] },
  { portal: 'arts', course: 'B.Com', departments: ['Commerce and accounts', 'Economics'], years: [17, 16, 14] },
  { portal: 'medicine', course: 'MBBS', departments: ['General medicine', 'Surgery', 'Paediatrics'], years: [11, 10, 9, 7, 5] },
  { portal: 'law', course: 'BA LLB', departments: ['Constitutional law', 'Corporate law'], years: [10, 9, 9, 7, 6] },
];
export const WORK: Record<PortalId, readonly string[]> = {
  engineering: [...EMPLOYERS.software, ...EMPLOYERS.core], management: EMPLOYERS.business, arts: [...EMPLOYERS.business, 'Tarang Networks'], medicine: EMPLOYERS.health, law: EMPLOYERS.law, general: EMPLOYERS.business,
};
const HEADLINES = ['Happy to run a mock, and honest about it', 'Been through six interviews this season. Ask me anything', 'Will read your CV line by line', 'Slow questions welcome', 'I got it wrong twice before I got it right'];

export interface Student {
  _id: Types.ObjectId;
  name: string;
  email: string;
  portal: PortalId;
  batch: string;
  year: number;
  senior: boolean;
  /** From 0 to 1: how much they use it. Decides most of what follows. */
  keen: number;
  joinedAt: Date;
  hosts: boolean;
}

export const hashOf = (password: string): Promise<string> => bcrypt.hash(password, 12);

export async function addStaff(password: string, accounts: Accounts): Promise<Record<keyof typeof STAFF, Types.ObjectId>> {
  const joinedAt = ago(96);
  const row = ({ name, email, role }: (typeof STAFF)[keyof typeof STAFF]) => {
    const standing = { campus: DEMO, role, batch: 'Staff', portal: 'general' as const, course: '', department: '', years: 2, year: 2, senior: true };
    return { _id: idOf(email), name, email, password, ...standing, memberships: [{ ...standing, joinedAt }], leaderboardOptIn: false, onboardedAt: joinedAt, emailVerifiedAt: joinedAt, honorCodeAcceptedAt: joinedAt, createdAt: joinedAt };
  };
  await accounts.add(Object.values(STAFF).map(row));
  return { admin: idOf(STAFF.admin.email), placement: idOf(STAFF.placement.email), alumni: idOf(STAFF.alumni.email) };
}

/** The twelve that `seedFields` makes, as the rest of the demo needs to know them. */
async function theTwelve(): Promise<Student[]> {
  const joinedAt = ago(74);
  await User.collection.updateMany({ _id: { $in: PAIRS.flatMap(({ junior, senior }) => [idOf(junior.email), idOf(senior.email)]) } }, { $set: { createdAt: joinedAt, 'memberships.0.joinedAt': joinedAt, emailVerifiedAt: joinedAt } });
  // Someone has to look after the feed.
  await User.collection.updateOne({ _id: idOf(MODERATOR.email) }, { $set: { role: 'moderator', 'memberships.0.role': 'moderator' } });
  const people = await User.find({ email: { $in: PAIRS.flatMap(({ junior, senior }) => [junior.email, senior.email]) } }).select('name email portal batch year senior').sort({ email: 1 }).lean();
  return people.map(({ _id, name, email, portal, batch, year, senior }) => ({ _id, name, email, portal, batch, year, senior, keen: 0.92, joinedAt, hosts: senior }));
}

/** Everyone on a course. Most joined in the first weeks, and a few more every week since. */
export async function addStudents(password: string, accounts: Accounts): Promise<Student[]> {
  const chance = new Chance(11);
  const name = names(chance);
  const students = COHORTS.flatMap(({ portal, course, departments, years }) => years.flatMap((count, index) => Array.from({ length: count }, () => {
    const studies = place({ portal, course, department: chance.pick(departments), years: years.length, year: index + 1 });
    const keen = chance.next();
    return { studies, keen, name: name.next().value, joinedAt: ago(chance.yes(0.5) ? 62 + chance.next() * 14 : 2 + chance.next() * 60), hosts: studies.senior && keen > 0.55 };
  })));
  const rows = students.map(({ studies, keen, name: called, joinedAt, hosts }, index) => {
    const role = studies.senior ? 'mentor' : 'student';
    const email = at(`student${index + 1}`);
    return {
      _id: idOf(email), name: called, email, password, campus: DEMO, ...studies, role, memberships: [{ campus: DEMO, ...studies, role, joinedAt }], createdAt: joinedAt, emailVerifiedAt: joinedAt, onboardedAt: joinedAt, honorCodeAcceptedAt: joinedAt,
      leaderboardOptIn: keen > 0.3, leagueTier: keen > 0.85 ? 2 : keen > 0.55 ? 1 : 0,
      ...(hosts ? { mentorProfile: { acceptingBookings: true, offers: ['mock_interview', 'resume_review', 'general_qa'], weeklyCapacity: 3, headline: chance.pick(HEADLINES), companies: [chance.pick(WORK[studies.portal])] } } : {}),
    };
  });
  await accounts.add(rows);
  const rest = rows.map((row, index): Student => ({ _id: row._id, name: row.name, email: row.email, portal: row.portal, batch: row.batch, year: row.year, senior: row.senior, keen: students[index].keen, joinedAt: row.createdAt, hosts: students[index].hosts }));
  return [...(await theTwelve()), ...rest];
}
