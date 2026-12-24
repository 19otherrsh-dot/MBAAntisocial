import { ApiError } from '../api/errors';
import { CvFile, ReferralRequest, type ICvFile } from '../models/Referral';
import { giveBackUsage, takeUsage } from '../plans/usage';
import { REFERRAL_STATUS_META, REFERRAL_STATUSES } from './states';

export const MAX_CV_BYTES = 2 * 1024 * 1024;
export const MAX_CVS = 3;
const megabytes = (bytes: number) => bytes / (1024 * 1024);

/** A name that is safe in a header and on any disk. */
export function tidyName(name: string): string {
  const base = name.normalize('NFKD').replace(/\.pdf$/i, '').replace(/[^\w .()-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
  return `${base || 'CV'}.pdf`;
}

/** Whether the bytes are a PDF, whatever the file is called or claims to be. */
export const isPdf = (data: Buffer): boolean => data.subarray(0, 5).toString('latin1') === '%PDF-';

const summary = (file: Pick<ICvFile, '_id' | 'name' | 'size' | 'createdAt'>) => ({ _id: String(file._id), name: file.name, size: file.size, createdAt: file.createdAt });
export type CvSummary = ReturnType<typeof summary>;

/** The ones they uploaded. Copies printed for a request belong to that request. */
const UPLOADED = { version: { $exists: false } };

export async function myCvs(userId: string): Promise<CvSummary[]> {
  return (await CvFile.find({ user: userId, ...UPLOADED }).sort({ createdAt: -1 }).lean()).map(summary);
}

export async function addCv(owner: { id: string; campus: string }, file: { name: string; data: Buffer }): Promise<CvSummary> {
  if (file.data.length > MAX_CV_BYTES) throw ApiError.unprocessable('That file is over 2 MB. Save it smaller and try again.');
  if (!isPdf(file.data)) throw ApiError.unprocessable('That is not a PDF. Save your CV as a PDF and try again.');
  if ((await CvFile.countDocuments({ user: owner.id, ...UPLOADED })) >= MAX_CVS) throw ApiError.conflict(`You can keep ${MAX_CVS} CVs. Delete one first.`);
  return keep(owner, { name: tidyName(file.name), data: file.data });
}

/** Keeps a copy of a printed version, to go with one request. Returns its id. */
export async function storeVersion(owner: { id: string; campus: string }, file: { name: string; data: Buffer; version: string }): Promise<string> {
  return (await keep(owner, file))._id;
}

async function keep(owner: { id: string; campus: string }, file: { name: string; data: Buffer; version?: string }): Promise<CvSummary> {
  const size = megabytes(file.data.length);
  if (!(await takeUsage(owner.campus, 'storageMb', size))) throw new ApiError(403, 'storage_full', 'Your college has used up its storage. Ask its admin to contact us.');
  try {
    return summary(await CvFile.create({ user: owner.id, campus: owner.campus, name: file.name, size: file.data.length, data: file.data, ...(file.version ? { version: file.version } : {}) }));
  } catch (error) {
    await giveBackUsage(owner.campus, 'storageMb', size);
    throw error;
  }
}

/** Deletes a CV everywhere: nobody it was sent to can open it afterwards. */
export async function removeCv(userId: string, id: string): Promise<void> {
  const file = await CvFile.findOneAndDelete({ _id: id, user: userId }).lean();
  if (!file) throw ApiError.notFound('That CV does not exist.');
  await ReferralRequest.updateMany({ cv: file._id }, { $unset: { cv: 1 } });
  await giveBackUsage(file.campus, 'storageMb', megabytes(file.size));
}

/** A request is over: the copy printed for it has done its job. An uploaded CV is the student's to keep. */
export async function releaseCopy(id: unknown): Promise<void> {
  if (!id) return;
  const copy = await CvFile.findOne({ _id: String(id), version: { $exists: true } }).select('user').lean();
  if (copy) await removeCv(String(copy.user), String(copy._id));
}

const READABLE = REFERRAL_STATUSES.filter((status) => REFERRAL_STATUS_META[status].cv);

/**
 * The file itself: for its owner, or for an alum it was sent to while they are
 * still dealing with the request. Everyone else is told there is no such file.
 */
export async function readCv(reader: { id: string; campus: string }, id: string): Promise<{ name: string; data: Buffer }> {
  const file = await CvFile.findById(id).select('+data').lean();
  const allowed =
    file && (String(file.user) === reader.id || (await ReferralRequest.exists({ cv: file._id, author: reader.id, campus: reader.campus, status: { $in: READABLE } })));
  if (!file || !allowed) throw ApiError.notFound('That CV does not exist, or is no longer shared with you.');
  // A lean read gives the driver's own wrapper around the bytes.
  const raw = file.data as unknown as Buffer | { buffer: Uint8Array };
  return { name: file.name, data: Buffer.isBuffer(raw) ? raw : Buffer.from(raw.buffer) };
}
