import AlumniProfile, { DIRECTORY_ORDER, type IAlumniProfile } from '../models/AlumniProfile';
import { everyWordIn, lookFor } from '../search/words';
import { GUARDED, readableWhere, type Viewer } from './visibility';

/**
 * Finding alumni by the beginnings of words.
 *
 * What everyone may read and where someone works are kept apart, because the
 * second is searched only by those it is open to.
 */
const OPEN = ['name', 'programme', 'department', 'city', 'industry', 'skills'] as const;
const WORK = GUARDED.employer.covers;
type Searched = Partial<Pick<IAlumniProfile, (typeof OPEN)[number] | (typeof WORK)[number]>>;

/** What a profile is found by. */
export const foundWords = (profile: Searched) => ({
  words: everyWordIn(OPEN.map((field) => profile[field])),
  workWords: everyWordIn(WORK.map((field) => profile[field])),
});

/** Brings it up to date, at every college they graduated from. Call after changing anything above. */
export async function keepFindable(userId: string): Promise<void> {
  const profiles = await AlumniProfile.find({ user: userId }).select([...OPEN, ...WORK].join(' ')).lean<Array<Searched & Pick<IAlumniProfile, '_id'>>>();
  await Promise.all(profiles.map((profile) => AlumniProfile.updateOne({ _id: profile._id }, { $set: foundWords(profile) }, { timestamps: false })));
}

/** How many are in a college's directory. */
export const directorySize = (campus: string) => AlumniProfile.countDocuments({ campus, listed: true }).hint(DIRECTORY_ORDER);

/** Each word has to begin one somewhere the viewer may look. */
export function profilesMatching(viewer: Viewer, typed: string, userId?: unknown): Array<Record<string, unknown>> {
  const wanted = lookFor(typed);
  // One letter is not a search yet. Only punctuation is, and finds nobody.
  if (wanted.length === 0) return typed.trim().length > 1 ? [{ _id: null }] : [];
  const mayReadWork = readableWhere(viewer, 'employer', userId);
  return wanted.map((word) => ({ $or: [{ words: word }, { $and: [mayReadWork, { workWords: word }] }] }));
}
