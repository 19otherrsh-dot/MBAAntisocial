import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import Upload, { type IUpload } from '../models/Upload';
import type { Chore } from '../jobs/chores';
import { giveBackUsage, takeUsage } from '../plans/usage';
import { endingOf, refusal, UPLOAD_KINDS, type UploadKind } from './kinds';
import { canUpload, fileStore, placeFor } from './store';

/**
 * Files sent from the browser straight to the file store, so their size is not
 * limited by what a web server will take. The browser asks, sends, and says it
 * is done; we then look at what arrived rather than believe what we were told.
 */
export const beginSchema = z.object({ kind: z.enum(Object.keys(UPLOAD_KINDS) as [UploadKind, ...UploadKind[]]), name: z.string().min(1).max(200), bytes: z.number().int().min(0) });

const MB = 1_048_576;
const ref = ({ kind, key }: Pick<IUpload, 'kind' | 'key'>) => ({ kind, key });

export async function beginUpload(by: Pick<Actor, 'id' | 'campus'>, { kind, name, bytes }: z.infer<typeof beginSchema>) {
  const store = fileStore();
  const no = refusal(kind, { name, size: bytes });
  if (no) throw ApiError.unprocessable(no);
  if (!(await takeUsage(by.campus, 'storageMb', bytes / MB))) throw new ApiError(403, 'storage_full', 'Your college has used all its file storage.');
  const _id = new Types.ObjectId();
  const upload = await Upload.create({ _id, campus: by.campus, user: by.id, kind, name, bytes, key: placeFor(kind, String(_id), endingOf(name)) });
  return { id: String(_id), ...store.permit(ref(upload)) };
}
export type UploadPermit = Awaited<ReturnType<typeof beginUpload>>;

/** Deletes a file and hands its space back to the college. */
export async function removeUpload(upload: IUpload): Promise<void> {
  await fileStore().remove(ref(upload));
  // Whoever deletes the row gives the space back, so it is given back once.
  if ((await Upload.deleteOne({ _id: upload._id })).deletedCount > 0) await giveBackUsage(upload.campus, 'storageMb', upload.bytes / MB);
}

/** Checks what arrived, and keeps or removes it. */
export async function finishUpload(by: Pick<Actor, 'id'>, id: string): Promise<{ id: string; bytes: number }> {
  const upload = await Upload.findOne({ _id: id, user: by.id }).lean<IUpload>();
  if (!upload) throw ApiError.notFound('That upload has expired. Send the file again.');
  if (upload.status === 'ready') return { id, bytes: upload.bytes };
  const found = await fileStore().inspect(ref(upload));
  if (!found) throw ApiError.conflict('The file did not arrive. Send it again.');
  const { maxBytes, store }: { maxBytes: number; store: string } = UPLOAD_KINDS[upload.kind];
  if (found.bytes > maxBytes || (store === 'image' && !found.width)) {
    await removeUpload(upload);
    throw ApiError.unprocessable('That file is too big, or not what it says it is.');
  }
  const ready = await Upload.updateOne({ _id: upload._id, status: 'pending' }, { $set: { status: 'ready', ...found } });
  // Pictures are made smaller on arrival, so less is used than was set aside. A file larger than it claimed is charged for.
  if (ready.modifiedCount > 0) {
    if (found.bytes < upload.bytes) await giveBackUsage(upload.campus, 'storageMb', (upload.bytes - found.bytes) / MB);
    else if (found.bytes > upload.bytes) await takeUsage(upload.campus, 'storageMb', (found.bytes - upload.bytes) / MB);
  }
  return { id, bytes: found.bytes };
}

/** Puts an uploaded file to use. Only its owner's, only once, and only as what it was sent as. */
export async function claimUpload(by: Pick<Actor, 'id' | 'campus'>, id: string, kind: UploadKind): Promise<IUpload> {
  const upload = await Upload.findOneAndUpdate({ _id: id, user: by.id, campus: by.campus, kind, status: 'ready', usedAt: { $exists: false } }, { $set: { usedAt: new Date() } }, { returnDocument: 'after' }).lean<IUpload>();
  if (!upload) throw ApiError.notFound('That upload has expired. Send the file again.');
  return upload;
}

export const linkTo = (upload: Pick<IUpload, 'kind' | 'key'>, width?: number) => fileStore().link(ref(upload), width);

export async function removeUploads(where: Record<string, unknown>): Promise<number> {
  let count = 0;
  for (const upload of await Upload.find(where).limit(500).lean<IUpload[]>()) {
    try {
      await removeUpload(upload);
      count += 1;
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', msg: 'upload not removed', upload: String(upload._id), error: String(error) }));
    }
  }
  return count;
}

/** Files nobody went on to use, a day later. */
export const sweepUploads = (now = new Date()) => removeUploads({ usedAt: { $exists: false }, createdAt: { $lt: new Date(now.getTime() - 86_400_000) } });
export const UNUSED_UPLOADS: Chore = { name: 'unused uploads', run: async () => (canUpload() ? sweepUploads() : 0) };
