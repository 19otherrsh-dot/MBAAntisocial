import { Types } from 'mongoose';
import type { Actor } from '../api/handler';
import User from '../models/User';
import { claimUpload, linkTo, removeUploads } from '../uploads/service';

/** Three times the largest one shown, for the sharpest screens. */
const WIDTH = 256;

/** Whatever they had before is deleted, so that a picture someone has replaced is gone. */
const dropOthers = (user: string, kept?: Types.ObjectId) =>
  removeUploads({ user: new Types.ObjectId(user), kind: 'avatar', usedAt: { $exists: true }, ...(kept ? { _id: { $ne: kept } } : {}) });

/** Shows an uploaded picture beside someone's name, in both apps. The address is ours, never one they give us. */
export async function setPicture(actor: Pick<Actor, 'id' | 'campus'>, uploadId: string): Promise<string> {
  const upload = await claimUpload(actor, uploadId, 'avatar');
  const image = linkTo(upload, WIDTH);
  await User.updateOne({ _id: actor.id }, { $set: { image } });
  await dropOthers(actor.id, upload._id);
  return image;
}

export async function removePicture(actor: Pick<Actor, 'id'>): Promise<void> {
  await User.updateOne({ _id: actor.id }, { $set: { image: '' } });
  await dropOthers(actor.id);
}
