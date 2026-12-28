import { Types } from 'mongoose';
import AlumniProfile, { type JoinedVia } from '../models/AlumniProfile';
import AlumniRecord, { type IAlumniRecord, type RecordFields } from '../models/AlumniRecord';
import User from '../models/User';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { OFFICE_ROLES, STAFF_ROLES } from '../constants';
import { instituteFor } from '../institutes/directory';
import { membershipAt } from '../membership/access';
import { changeMembership, joinCollege } from '../membership/service';
import { assertRoomForMember } from '../plans/usage';
import { batchOf } from './batch';
import { keepFindable } from './findable';
import { keysOf } from './identity';
import type { PortalId } from '../portals';
import { LONGEST_COURSE, portalForCourse } from '../portals/studies';

/**
 * Accepting someone as a graduate. Every way in ends here: their link, a match
 * on the list, batchmates vouching, or the alumni office. So there is one place
 * that gives the role, ties the record to the account, and writes it down.
 */
export interface Acceptance {
  campus: string;
  userId: string;
  via: JoinedVia;
  /** Their line on the college's list, or what is known when they have none yet. */
  record: { id: string } | (Partial<RecordFields> & Pick<RecordFields, 'name' | 'email' | 'gradYear'>);
  /** What they corrected on the way in. Goes on their profile, not the college's record. */
  corrections?: Partial<Pick<RecordFields, 'employer' | 'jobTitle' | 'city' | 'industry'>>;
  /** Who decided, when a person did. */
  by?: { id: string; name: string; role: string };
}

export interface Standing {
  role: 'alumni';
  batch: string;
  portal: PortalId;
  course: string;
  years: number;
  year: number;
  senior: true;
  alumniConfirmedAt: Date;
  alumniConfirmedBy?: Types.ObjectId;
}

async function standingFor(campus: string, record: Pick<IAlumniRecord, 'programme' | 'gradYear'>, by?: Acceptance['by']): Promise<Standing> {
  const { programmes } = await instituteFor(campus);
  const programme = programmes.find((entry) => entry.name.toLowerCase() === record.programme.toLowerCase());
  const years = Math.min(programme?.durationYears ?? 2, LONGEST_COURSE);
  return {
    role: 'alumni',
    batch: batchOf(record.gradYear, years),
    portal: portalForCourse(record.programme),
    course: record.programme.slice(0, 60),
    years,
    year: years,
    senior: true,
    alumniConfirmedAt: new Date(),
    ...(by && Types.ObjectId.isValid(by.id) ? { alumniConfirmedBy: new Types.ObjectId(by.id) } : {}),
  };
}

/** Someone who has an account: a new membership, or a student here who has graduated. Staff keep their role. */
async function enrol(campus: string, userId: string, standing: Standing): Promise<void> {
  const user = await User.findById(userId).select('campus batch portal course department years year senior role memberships suspendedAt createdAt').lean();
  if (!user) throw ApiError.notFound('That account no longer exists.');
  const here = membershipAt(user, campus);
  if (here?.suspendedAt) throw ApiError.forbidden('Your account is suspended at this college. Contact its alumni office.');
  if (!here) {
    await assertRoomForMember(campus);
    await joinCollege(userId, { campus, ...standing });
  } else if (![...STAFF_ROLES, ...OFFICE_ROLES].includes(here.role)) {
    await changeMembership(userId, campus, standing);
  }
}

/** Takes the record for this account, or makes one. A record belongs to one account, so two people cannot both be let in on it. */
async function takeRecord(input: Acceptance) {
  return claimOrCreate(input).catch((error: { code?: number }) => {
    if (error?.code === 11000) throw ApiError.conflict('You have already joined this college.');
    throw error;
  });
}

async function claimOrCreate({ campus, userId, record, via }: Acceptance): Promise<{ record: IAlumniRecord; undo: () => Promise<unknown> }> {
  if (!('id' in record)) {
    const created = await AlumniRecord.create({
      rollNumber: '', programme: '', ...record, campus, keys: keysOf({ rollNumber: '', programme: '', ...record }),
      source: via === 'member' ? 'manual' : 'request', claimedBy: userId, claimedAt: new Date(),
    });
    return { record: created.toObject(), undo: () => AlumniRecord.deleteOne({ _id: created._id }) };
  }
  const taken = await AlumniRecord.findOneAndUpdate(
    { _id: record.id, campus, claimedBy: { $exists: false } },
    { $set: { claimedBy: userId, claimedAt: new Date() }, $unset: { disputedAt: 1 } },
    { returnDocument: 'after' }
  ).lean<IAlumniRecord>();
  if (!taken) throw ApiError.conflict('Someone has already joined with this record. If that was not you, contact your alumni office.');
  return { record: taken, undo: () => AlumniRecord.updateOne({ _id: taken._id, claimedBy: userId }, { $unset: { claimedBy: 1, claimedAt: 1 } }) };
}

export async function acceptAlum(input: Acceptance, enrolAs = (standing: Standing) => enrol(input.campus, input.userId, standing)): Promise<IAlumniRecord> {
  const { campus, userId, via, corrections, by } = input;
  const { record, undo } = await takeRecord(input);
  try {
    await enrolAs(await standingFor(campus, record, by));
    const account = await User.findById(userId).select('name').lean();
    const { programme, department, gradYear, phone } = record;
    const work = { employer: record.employer, jobTitle: record.jobTitle, industry: record.industry, city: record.city, ...corrections };
    await AlumniProfile.updateOne(
      { campus, user: userId },
      { $setOnInsert: { name: account?.name ?? record.name, programme, department, gradYear, phone, ...work, joinedVia: via } },
      { upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    await keepFindable(userId);
    await recordAudit({
      actor: by ? { ...by, campus } : { id: userId, name: account?.name, role: 'alumni', campus },
      action: 'alumni.joined',
      target: { type: 'user', id: userId, label: account?.name },
      detail: { via, record: String(record._id) },
    });
    return record;
  } catch (error) {
    await undo();
    throw error;
  }
}
