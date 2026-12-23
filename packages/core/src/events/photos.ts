import { ApiError } from '../api/errors';
import { AlumniEvent, EventBooking, EventPhoto, type IAlumniEvent, type IEventPhoto } from '../models/AlumniEvent';
import Upload, { type IUpload } from '../models/Upload';
import User from '../models/User';
import { canUpload } from '../uploads/store';
import { claimUpload, linkTo, removeUpload } from '../uploads/service';
import { openTo, runBy, type Organiser, type Visitor } from './people';

/** Photos of an event, from the people who were there, for the people it was open to. */
export const PHOTO_PAGE = 60;
/** Enough for an album, not for a backup. */
export const PHOTOS_EACH = 60;

export const mayAdd = async (visitor: Visitor, event: Pick<IAlumniEvent, '_id' | 'startsAt'>): Promise<boolean> =>
  event.startsAt <= new Date() && Boolean(await EventBooking.exists({ event: event._id, user: visitor.actor.id, status: 'confirmed' }));

async function present(photos: IEventPhoto[], me: string, organiser: boolean) {
  if (!canUpload()) return [];
  const [uploads, people] = await Promise.all([
    Upload.find({ _id: { $in: photos.map((photo) => photo.upload) } }).lean<IUpload[]>(), User.find({ _id: { $in: photos.map((photo) => photo.user) } }).select('name').lean(),
  ]);
  const file = new Map(uploads.map((upload) => [String(upload._id), upload]));
  const names = new Map(people.map((person) => [String(person._id), person.name]));
  return photos.flatMap((photo) => {
    const upload = file.get(String(photo.upload));
    if (!upload) return [];
    return [{
      id: String(photo._id), small: linkTo(upload, 480), large: linkTo(upload, 1600), width: photo.width, height: photo.height, by: names.get(String(photo.user)) ?? '',
      mine: String(photo.user) === me, canRemove: organiser || String(photo.user) === me, hidden: Boolean(photo.hiddenAt),
    }];
  });
}
export type PhotoView = Awaited<ReturnType<typeof present>>[number];

const newest = (where: Record<string, unknown>, before?: Date) =>
  EventPhoto.find({ ...where, ...(before ? { createdAt: { $lt: before } } : {}) }).sort({ createdAt: -1 }).limit(PHOTO_PAGE).lean<IEventPhoto[]>();

async function seen(visitor: Visitor, eventId: string): Promise<IAlumniEvent> {
  const event = await AlumniEvent.findOne({ _id: eventId, status: 'published', ...openTo(visitor) }).lean<IAlumniEvent>();
  if (!event) throw ApiError.notFound('That event is no longer here.');
  return event;
}

export async function listPhotos(visitor: Visitor, eventId: string, before?: Date) {
  const event = await seen(visitor, eventId);
  const photos = await newest({ event: event._id, hiddenAt: { $exists: false } }, before);
  return { photos: await present(photos, visitor.actor.id, false), next: photos.length === PHOTO_PAGE ? photos[photos.length - 1].createdAt : null, canAdd: canUpload() && (await mayAdd(visitor, event)) };
}
export type PhotoList = Awaited<ReturnType<typeof listPhotos>>;

export async function addPhoto(visitor: Visitor, eventId: string, uploadId: string): Promise<void> {
  const event = await seen(visitor, eventId);
  if (!(await mayAdd(visitor, event))) throw ApiError.forbidden('Photos are from people who were there, once it has started.');
  if ((await EventPhoto.countDocuments({ event: event._id, user: visitor.actor.id })) >= PHOTOS_EACH) throw ApiError.conflict(`That is ${PHOTOS_EACH} photos from you, which is the most for one event.`);
  const upload = await claimUpload(visitor.actor, uploadId, 'photo');
  await EventPhoto.create({ campus: event.campus, event: event._id, user: visitor.actor.id, upload: upload._id, width: upload.width, height: upload.height });
}

export async function deletePhoto(photo: IEventPhoto): Promise<void> {
  const upload = await Upload.findById(photo.upload).lean<IUpload>();
  if (upload) await removeUpload(upload);
  await EventPhoto.deleteOne({ _id: photo._id });
}

export async function removeOwnPhoto(visitor: Visitor, eventId: string, id: string): Promise<void> {
  const photo = await EventPhoto.findOne({ _id: id, event: eventId, campus: visitor.actor.campus, user: visitor.actor.id }).lean<IEventPhoto>();
  if (!photo) throw ApiError.notFound('That photo has already gone.');
  await deletePhoto(photo);
}

/** Someone in it would rather not be. It comes down straight away, and an organiser decides whether it goes back. */
export async function askToRemove(visitor: Visitor, eventId: string, id: string): Promise<void> {
  const event = await seen(visitor, eventId);
  await EventPhoto.updateOne({ _id: id, event: event._id, hiddenAt: { $exists: false } }, { $set: { hiddenAt: new Date() } });
}

/* ───────────────── The organisers' side ───────────────── */

async function run(organiser: Organiser, eventId: string): Promise<IAlumniEvent> {
  const event = await AlumniEvent.findOne({ _id: eventId, ...runBy(organiser) }).lean<IAlumniEvent>();
  if (!event) throw ApiError.notFound('That event is no longer here.');
  return event;
}

export async function hiddenPhotos(organiser: Organiser, eventId: string): Promise<PhotoView[]> {
  const event = await run(organiser, eventId);
  return present(await newest({ event: event._id, hiddenAt: { $exists: true } }), organiser.actor.id, true);
}

export async function decidePhoto(organiser: Organiser, eventId: string, id: string, keep: boolean): Promise<void> {
  const event = await run(organiser, eventId);
  const photo = await EventPhoto.findOne({ _id: id, event: event._id }).lean<IEventPhoto>();
  if (!photo) throw ApiError.notFound('That photo has already gone.');
  if (keep) await EventPhoto.updateOne({ _id: photo._id }, { $unset: { hiddenAt: 1 } });
  else await deletePhoto(photo);
}
