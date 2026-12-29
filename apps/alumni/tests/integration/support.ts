import type { EventInput } from '@campus/core/events/manage';
import type { Organiser } from '@campus/core/events/people';
import { FakeProvider } from '@campus/core/testing/fake-provider';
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
  findable: await import('@campus/core/alumni/findable'),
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
  reports: await import('@/lib/feed/reports'),
  hidings: await import('@campus/core/moderation/hidings'),
  records: await import('@/lib/records/service'),
  mailJob: await import('@/lib/mail/job'),
  campaigns: await import('@/lib/mail/campaigns'),
  preferences: await import('@/lib/mail/preferences'),
  events: await import('@/lib/mail/events'),
  Chapter: (await import('@campus/core/models/Chapter')).default,
  eventModels: await import('@campus/core/models/AlumniEvent'),
  paymentModels: await import('@campus/core/models/Payment'),
  duesModels: await import('@campus/core/models/Dues'),
  Upload: (await import('@campus/core/models/Upload')).default,
  Notice: (await import('@campus/core/models/Notification')).default,
  organiser: await import('@/lib/organiser'),
  account: await import('@campus/core/payments/account'),
  settle: await import('@campus/core/payments/settle'),
  money: await import('@campus/core/payments/office'),
  booking: await import('@campus/core/events/booking'),
  // Every model has to be here before the test database gets its unique indexes, or nothing stops a second reminder.
  reminders: { ...(await import('@campus/core/jobs/reminders')), ...(await import('@campus/core/events/reminders')), ...(await import('@campus/core/dues/reminders')), ...(await import('@campus/core/mentoring/reminders')) },
  report: { ...(await import('@campus/core/reporting/report')), ...(await import('@campus/core/reporting/pilot')) },
  Programme: (await import('@campus/core/models/MentoringProgramme')).default,
  Referral: (await import('@campus/core/models/Referral')).ReferralRequest,
  manage: await import('@campus/core/events/manage'),
  reading: await import('@campus/core/events/read'),
  door: await import('@campus/core/events/checkin'),
  photos: await import('@campus/core/events/photos'),
  dues: await import('@campus/core/dues/service'),
  Pay: { ...(await import('@campus/core/payments/start')), ...(await import('@campus/core/payments/invoices')) },
  givingModels: await import('@campus/core/models/Giving'),
  giving: { ...(await import('@campus/core/giving/give')), ...(await import('@campus/core/giving/office')), ...(await import('@campus/core/giving/read')), ...(await import('@campus/core/giving/statement')), ...(await import('@campus/core/giving/chores')) },
  billingModels: await import('@campus/core/models/Billing'),
  billing: { ...(await import('@campus/core/billing/buy')), ...(await import('@campus/core/billing/office')), ...(await import('@campus/core/billing/state')), ...(await import('@campus/core/billing/platform')), ...(await import('@campus/core/billing/chores')) },
  usage: await import('@campus/core/plans/usage'),
  uploads: await import('@campus/core/uploads/service'),
  store: await import('@campus/core/uploads/store'),
  blocks: await import('@campus/core/safety/blocks'),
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
    id: String(user._id), name: user.name, email: user.email, campus, campusName: campus, batch: '', portal: 'management', course: '', department: '', years: 2, year: 2, senior: true, role, canMentor: false, canModerate: false, canReadReport: false,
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
    await lib().findable.keepFindable(String(user._id));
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
  const provider = new FakeProvider();
  /** A college with an account to be paid into, and the two people running events use most. */
  const sellingCollege = async (name: string, gstin = '27AAPFU0939F1ZV') => {
    await college(name);
    lib().account.usePaymentProvider(() => provider);
    const staff = await office(name);
    await lib().account.connectAccount(staff, { keyId: 'rzp_test_abc12345', keySecret: 'secret-secret' });
    await lib().account.saveBilling(staff, { legalName: `${name} Alumni Association`, address: '1 Campus Road', gstin, state: '27', prefix: 'AA', sac: { event: '998596', dues: '999599', plan: '' } });
    return { staff, run: { actor: staff, chapters: null } };
  };
  const HOUR = 3_600_000;
  const eventInput = (over: Partial<EventInput> = {}): EventInput => ({
    title: 'Reunion', kind: 'reunion', about: '', startsAt: new Date(Date.now() + 48 * HOUR), endsAt: new Date(Date.now() + 52 * HOUR), venue: 'Main lawn', city: 'Pune', state: '', link: '',
    audiences: ['college'], capacity: 10, maxGuests: 2, closesAt: new Date(Date.now() + 47 * HOUR), refundUntil: new Date(Date.now() + 24 * HOUR),
    ticketTypes: [{ name: 'Alum', who: 'alum', price: 118_000, gstRate: 18, limit: 0 }, { name: 'Guest', who: 'guest', price: 50_000, gstRate: 18, limit: 0 }], ...over,
  });
  const FREE: EventInput['ticketTypes'] = [{ name: 'Alum', who: 'alum', price: 0, gstRate: 0, limit: 0 }, { name: 'Guest', who: 'guest', price: 0, gstRate: 0, limit: 0 }];
  const publish = async (run: Organiser, over: Partial<EventInput> = {}) => {
    const { id } = await lib().manage.createEvent(run, eventInput(over));
    await lib().manage.publishEvent(run, id);
    const event = await lib().manage.readRun(run, id);
    const ticket = (who: 'alum' | 'guest') => event.ticketTypes.find((each) => each.who === who)!.id;
    const party = (guests = 0, wait = false) => ({ ticket: ticket('alum'), guests: Array.from({ length: guests }, (_, i) => ({ name: `Guest ${i + 1}`, ticket: ticket('guest') })), wait });
    return { id, party };
  };
  /** Pays, as they would on the payment page. */
  const pay = async (paymentId: string) => {
    const payment = (await lib().paymentModels.Payment.findById(paymentId).lean())!;
    provider.pay(payment.orderId!);
    return lib().settle.settle(payment);
  };
  return { college, actor, office, alum, drain, upload, tokenOf, provider, sellingCollege, eventInput, FREE, publish, pay, HOUR };
}

export const CHOICES = { directory: true, college_email: true };
export const status = (code: number) => (error: { status?: number }) => error.status === code;
