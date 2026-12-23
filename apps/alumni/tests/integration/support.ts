import type { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import type { Level } from '@campus/core/alumni/visibility';

export const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  Record: (await import('@campus/core/models/AlumniRecord')).default,
  Profile: (await import('@campus/core/models/AlumniProfile')).default,
  imports: await import('@campus/core/models/AlumniImport'),
  JoinRequest: (await import('@campus/core/models/JoinRequest')).default,
  Consent: (await import('@campus/core/models/ConsentRecord')).default,
  Post: (await import('@campus/core/models/AlumniPost')).default,
  Audit: (await import('@campus/core/models/AuditLog')).default,
  mail: await import('@campus/core/models/Campaign'),
  institutes: (await import('@campus/core/institutes/directory')).institutes,
  access: await import('@campus/core/membership/access'),
  lifecycle: await import('@campus/core/account/lifecycle'),
  accept: await import('@campus/core/alumni/accept'),
  members: await import('@campus/core/alumni/members'),
  consent: await import('@campus/core/alumni/consent'),
  queue: await import('@campus/core/jobs/queue'),
  importing: await import('@/lib/imports/service'),
  jobs: await import('@/lib/jobs'),
  links: await import('@/lib/joining/links'),
  claims: await import('@/lib/joining/claims'),
  requests: await import('@/lib/joining/requests'),
  member: await import('@/lib/member'),
  directory: await import('@/lib/people/directory'),
  profile: await import('@/lib/people/profile'),
  chapters: await import('@/lib/people/chapters'),
  feed: await import('@/lib/feed/service'),
  records: await import('@/lib/records/service'),
  mailJob: await import('@/lib/mail/job'),
  preferences: await import('@/lib/mail/preferences'),
  events: await import('@/lib/mail/events'),
});
export type Lib = Awaited<ReturnType<typeof load>>;

let seq = 0;
const next = () => (seq += 1);

export function helpers(lib: () => Lib) {
  const college = async (name: string) => {
    await lib().Institute.create({ key: name, name, slug: name.toLowerCase().replace(/\W+/g, '-'), apps: { student: true, alumni: true }, plan: 'pilot', status: 'active' });
    lib().institutes.forget();
    return name;
  };
  const actor = (user: { _id: Types.ObjectId; name: string; email: string }, campus: string, role: Actor['role'] = 'alumni'): Actor => ({
    id: String(user._id), name: user.name, email: user.email, campus, campusName: campus, batch: '', year: 2, role, canMentor: false, canModerate: false, canReadReport: false,
    isAdmin: false, isAlumniOffice: role === 'alumni_office', isVerified: true, canPostReferrals: false, twoFactorEnabled: true, sid: 's',
  });
  const office = async (campus: string) => {
    const user = await lib().User.create({ name: `Office ${next()}`, email: `office${seq}@x.edu`, password: 'password1234', campus, batch: 'Staff', year: 2, role: 'alumni_office' });
    return actor(user, campus, 'alumni_office');
  };
  /** A confirmed alum with a profile, listed unless told otherwise. */
  const alum = async (campus: string, gradYear: number, over: { listed?: boolean; visibility?: Partial<Record<'email' | 'phone' | 'employer', Level>>; name?: string; [field: string]: unknown } = {}) => {
    const { listed = true, visibility = {}, name = `Alum ${next()}`, collegeEmail = false, via = 'link', ...fields } = over;
    const user = await lib().User.create({ name, email: `alum${next()}@x.edu`, password: 'password1234', campus, batch: '2013-15', year: 2, role: 'student', emailVerifiedAt: new Date() });
    await lib().accept.acceptAlum({ campus, userId: String(user._id), via: via as 'link', record: { name, email: user.email, gradYear } });
    await lib().Profile.updateOne({ campus, user: user._id }, { $set: { listed, collegeEmail, ...fields, ...Object.fromEntries(Object.entries(visibility).map(([key, level]) => [`visibility.${key}`, level])) } });
    return lib().member.memberOf(actor(user, campus));
  };
  const drain = () => lib().jobs.drainJobs(30_000);
  /** Uploads, checks and, unless told not to, imports a list. */
  const upload = async (by: Actor, headers: string[], rows: string[][], mapping: Record<string, number>, onMatch: 'fill' | 'replace' | 'leave' = 'fill', apply = true) => {
    const { id } = await lib().importing.startImport(by, { fileName: 'list.csv', headers, rowCount: rows.length });
    await lib().importing.addRows(by.campus, id, 0, rows);
    await lib().importing.checkImport(by.campus, id, mapping, onMatch);
    await drain();
    if (apply) {
      await lib().importing.applyImport(by.campus, id);
      await drain();
    }
    return { id, progress: await lib().importing.importProgress(by.campus, id) };
  };
  const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;
  return { college, actor, office, alum, drain, upload, tokenOf };
}

export const CHOICES = { directory: true, college_email: true };
export const status = (code: number) => (error: { status?: number }) => error.status === code;
