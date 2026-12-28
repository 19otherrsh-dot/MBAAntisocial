import { z } from 'zod';
import { ApiError } from '../api/errors';
import { oneMore, pageFrom, paginate, type Pagination } from '../api/handler';
import Enquiry, { type IEnquiry } from '../models/Enquiry';
import User from '../models/User';
import { notifyMany } from '../notifications';
import { DAY_MS } from '../time';
import { COLLEGE_SIZES, ENQUIRY_STATES, SETTLED, type EnquiryInput, type EnquiryState } from './form';

/** People who asked about the platform are not kept on file for ever. */
const KEPT_DAYS = { open: 365, settled: 180 };
const forgetAfter = (state: EnquiryState, now = new Date()): Date => new Date(now.getTime() + (SETTLED.includes(state) ? KEPT_DAYS.settled : KEPT_DAYS.open) * DAY_MS);

/** Takes one in, and tells the platform team. Sent twice, it is one, with what was said last. */
export async function enquire({ website, ...given }: EnquiryInput): Promise<void> {
  // A program filled in what people cannot see. It is told the same as anyone, and learns nothing.
  if (website) return;
  const before = await Enquiry.findOneAndUpdate({ email: given.email, state: 'new' }, { $set: { ...given, forgetAt: forgetAfter('new') } }, { upsert: true, returnDocument: 'before' }).lean();
  if (before) return;
  const team = await User.find({ platformRole: 'operator' }).select('_id').limit(20).lean();
  await notifyMany(team.map(({ _id }) => ({
    user: _id, kind: 'enquiry', app: 'student', href: '/platform?tab=enquiries',
    title: `${given.college} would like to hear more`, body: `${given.name}. ${COLLEGE_SIZES[given.size]} students.`,
  })));
}

const ANSWERED = { new: 0, talking: 0, pilot: 0, won: 0, lost: 0 } satisfies Record<EnquiryState, number>;

export async function enquiries(state: EnquiryState | undefined, page: Pagination) {
  const [rows, counts] = await Promise.all([
    Enquiry.find(state ? { state } : { state: { $nin: SETTLED } }).sort({ createdAt: -1 }).skip(paginate(page).skip).limit(oneMore(page)).select('-forgetAt').lean<IEnquiry[]>(),
    Enquiry.aggregate<{ _id: EnquiryState; count: number }>([{ $group: { _id: '$state', count: { $sum: 1 } } }]),
  ]);
  const { rows: shown, pagination } = pageFrom(page, rows);
  return { enquiries: shown.map((row) => ({ ...row, _id: String(row._id) })), counts: { ...ANSWERED, ...Object.fromEntries(counts.map(({ _id, count }) => [_id, count])) }, pagination };
}
export type EnquiryList = Awaited<ReturnType<typeof enquiries>>;
export type EnquiryRow = EnquiryList['enquiries'][number];

const states = Object.keys(ENQUIRY_STATES) as [EnquiryState, ...EnquiryState[]];
export const stateSchema = z.enum(states);
export const moveSchema = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i, 'That does not look like a valid id.'), state: stateSchema, note: z.string().trim().max(1000).default('') });

export async function moveEnquiry({ id, state, note }: z.infer<typeof moveSchema>): Promise<void> {
  const { matchedCount } = await Enquiry.updateOne({ _id: id }, { $set: { state, note, forgetAt: forgetAfter(state) } });
  if (!matchedCount) throw ApiError.notFound('That enquiry does not exist.');
}
/** At once, for someone who asks to be forgotten. */
export async function forgetEnquiry(id: string): Promise<void> {
  const { deletedCount } = await Enquiry.deleteOne({ _id: id });
  if (!deletedCount) throw ApiError.notFound('That enquiry does not exist.');
}
