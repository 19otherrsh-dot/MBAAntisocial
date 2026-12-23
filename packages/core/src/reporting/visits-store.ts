import AlumniProfile, { type IAlumniProfile } from '../models/AlumniProfile';
import { visitChange } from './visits';

/** One write per person per day. Counting is never a reason for a page not to open. */
export async function noteVisit(profile: Pick<IAlumniProfile, '_id' | 'visits'>, now = new Date()): Promise<void> {
  const change = visitChange(profile.visits, now);
  if (!change) return;
  const $set = Object.fromEntries(Object.entries(change).map(([day, date]) => [`visits.${day}`, date]));
  // Coming here is not a change to the profile, so `updatedAt` stays as it was.
  await AlumniProfile.updateOne({ _id: profile._id }, { $set }, { timestamps: false }).catch((error) => console.error('[visits] not noted:', String(error)));
}
