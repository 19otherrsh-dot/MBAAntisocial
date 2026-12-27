import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { instituteFor, institutes } from '../institutes/directory';
import Cv, { type ICv } from '../models/Cv';
import Institute from '../models/Institute';
import { CV_LIMITS, tailor, type CvContent, type CvVersionInput } from './content';
import { DEFAULT_FORMAT, type CvFormat } from './format';

type Owner = Pick<Actor, 'id' | 'name' | 'email' | 'campus' | 'batch' | 'course'>;
const own = (owner: Pick<Owner, 'id' | 'campus'>) => ({ user: owner.id, campus: owner.campus });

const shape = (cv: ICv) => ({
  content: { contact: cv.contact, entries: cv.entries } as CvContent,
  revision: cv.revision,
  updatedAt: cv.updatedAt,
  versions: cv.versions.map(({ _id, name, track, headline, leftOut, updatedAt }) => ({ _id: String(_id), name, track, headline, leftOut, updatedAt })),
});
export type CvView = ReturnType<typeof shape>;
export type CvVersionView = CvView['versions'][number];

/** Someone's CV, or a blank one with what we already know filled in. Nothing is stored until they save. */
export async function myCv(owner: Owner): Promise<CvView> {
  const cv = await Cv.findOne(own(owner)).lean<ICv>();
  if (cv) return shape(cv);
  return {
    content: { contact: { name: owner.name, programme: [owner.course, owner.batch].filter(Boolean).join(', '), phone: '', email: owner.email, place: '', link: '' }, entries: [] },
    revision: 0, updatedAt: new Date(0), versions: [],
  };
}

/** Saves the facts. `revision` is the one the person was looking at; if someone, or another tab, has saved since, theirs is not lost. */
export async function saveContent(owner: Owner, content: CvContent, revision: number): Promise<CvView> {
  const moved = () => ApiError.conflict('This CV was changed somewhere else since you opened it. Copy what you just typed, reload, and add it again.');
  if (revision === 0) {
    try {
      return shape((await Cv.create({ ...own(owner), ...content, versions: [{ name: 'General' }] })).toObject<ICv>());
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw moved();
      throw error;
    }
  }
  const saved = await Cv.findOneAndUpdate({ ...own(owner), revision }, { $set: content, $inc: { revision: 1 } }, { returnDocument: 'after', runValidators: true }).lean<ICv>();
  if (!saved) throw moved();
  return shape(saved);
}

const noVersion = () => ApiError.notFound('That version does not exist.');

export async function addVersion(owner: Owner, input: CvVersionInput): Promise<CvView> {
  const saved = await Cv.findOneAndUpdate({ ...own(owner), [`versions.${CV_LIMITS.versions - 1}`]: { $exists: false } }, { $push: { versions: input } }, { returnDocument: 'after', runValidators: true }).lean<ICv>();
  if (saved) return shape(saved);
  if (await Cv.exists(own(owner))) throw ApiError.conflict(`You can keep ${CV_LIMITS.versions} versions. Delete one first.`);
  throw ApiError.conflict('Write your CV first, then make versions of it.');
}

export async function changeVersion(owner: Owner, id: string, input: CvVersionInput): Promise<CvView> {
  const set = Object.fromEntries(Object.entries({ ...input, updatedAt: new Date() }).map(([field, value]) => [`versions.$.${field}`, value]));
  const saved = await Cv.findOneAndUpdate({ ...own(owner), 'versions._id': id }, { $set: set }, { returnDocument: 'after', runValidators: true }).lean<ICv>();
  if (!saved) throw noVersion();
  return shape(saved);
}

export async function removeVersion(owner: Owner, id: string): Promise<CvView> {
  const cv = await Cv.findOne(own(owner)).lean<ICv>();
  if (!cv?.versions.some((version) => String(version._id) === id)) throw noVersion();
  const saved = await Cv.findOneAndUpdate({ ...own(owner), 'versions._id': id, 'versions.1': { $exists: true } }, { $pull: { versions: { _id: id } } }, { returnDocument: 'after' }).lean<ICv>();
  if (!saved) throw ApiError.conflict('Keep at least one version.');
  return shape(saved);
}

/** One version, ready to print. */
export async function versionOf(owner: Owner, id: string): Promise<{ content: CvContent; version: CvVersionView }> {
  const cv = await myCv(owner);
  const version = cv.versions.find((entry) => entry._id === id);
  if (!version) throw noVersion();
  return { content: tailor(cv.content, version), version };
}

export async function formatFor(campus: string): Promise<CvFormat> {
  return (await instituteFor(campus)).cvFormat ?? DEFAULT_FORMAT;
}

export async function setFormat(actor: Actor, format: CvFormat): Promise<void> {
  const saved = await Institute.findOneAndUpdate({ key: actor.campus }, { $set: { cvFormat: format } }, { returnDocument: 'after', runValidators: true }).lean();
  if (!saved) throw ApiError.conflict('Your college is not set up on the platform yet. Ask its admin to contact us.');
  institutes.forget();
  await recordAudit({ actor, action: 'college.cv_format', target: { type: 'college', id: String(saved._id), label: saved.name }, detail: { pages: format.pages, sections: format.sections.map(({ id }) => id).join(', ') } });
}
