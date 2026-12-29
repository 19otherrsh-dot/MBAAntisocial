import { institutes } from '@campus/core/institutes/directory';
import AuditLog, { type AuditAction } from '@campus/core/models/AuditLog';
import Institute from '@campus/core/models/Institute';
import { PaymentAccount } from '@campus/core/models/Payment';
import { seedFields } from '../seed-fields';
import { seedGiving } from '../seed-giving';
import { Accounts, signInsAt } from './accounts';
import { addActivity } from './activity';
import { addAlumni } from './alumni';
import { addCampusLife } from './campus';
import { clearDemo } from './clear';
import { addLearning } from './learning';
import { DEMO } from './made-up';
import { addStaff, addStudents, hashOf, STAFF } from './people';
import { addPlacements } from './placements';

/** The college itself. What was set for it by hand on the platform page, such as a web address, stays. */
async function openCollege(): Promise<void> {
  const settings = {
    name: DEMO, openSignup: false, emailDomains: [], demo: true, feed: 'college', apps: { student: true, alumni: true }, plan: 'standard', status: 'active', limited: false, branding: { logoUrl: '', colour: '#0f766e' }, portals: [],
    programmes: [['B.Tech', 4], ['MBA', 2], ['B.Com', 3], ['MBBS', 5], ['BA LLB', 5]].map(([name, durationYears]) => ({ name, durationYears })), departments: ['Computer science', 'Mechanical', 'Finance', 'General medicine', 'Constitutional law'], alumniOffice: { replyTo: STAFF.alumni.email, joinOpen: true },
  };
  await Institute.updateOne({ key: DEMO }, { $set: settings, $setOnInsert: { key: DEMO, slug: 'demo-university' }, $unset: { pilot: 1, cvFormat: 1, limits: 1 } }, { upsert: true, runValidators: true });
  institutes.forget();
}

export async function build(password: string): Promise<{ students: number; alumni: number; visitors: number }> {
  const signIns = await signInsAt();
  const accounts = new Accounts(signIns);
  // Before anyone is in it: on a live site, not one made-up post may be seen elsewhere, even for a moment or after stopping halfway.
  await openCollege();
  const { visitors } = await clearDemo(signIns);
  await seedFields(password, accounts);
  const hash = await hashOf(password);
  const staff = await addStaff(hash, accounts);
  const students = await addStudents(hash, accounts);
  await addActivity(students);
  await Promise.all([addLearning(students), addPlacements(students, staff.placement), addCampusLife(students, staff)]);
  const alumni = await addAlumni(hash, accounts, staff.alumni, students);
  await seedGiving(DEMO, { _id: staff.alumni, name: STAFF.alumni.name, email: STAFF.alumni.email }, alumni[1], { address: '1 College Road, Pune 411007', state: '27' });
  // Sixteen gifts written down in the same second would be the first thing anyone saw in the log.
  await AuditLog.collection.deleteMany({ campus: DEMO, action: { $in: ['gift.recorded', 'giving.setup'] satisfies AuditAction[] } });
  await accounts.clearTheRest();
  return { students: students.length, alumni: alumni.length, visitors };
}

export async function remove(): Promise<void> {
  const { visitors } = await clearDemo();
  await PaymentAccount.deleteMany({ campus: DEMO });
  // Someone real still belongs to it, and an account has to belong somewhere.
  if (visitors > 0) throw new Error(`Everything made up is gone. ${visitors} real ${visitors === 1 ? 'account belongs' : 'accounts belong'} to Demo University, so the college itself stays.`);
  await Institute.deleteOne({ key: DEMO });
  institutes.forget();
}
