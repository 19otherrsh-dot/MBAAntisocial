import type { PersonalData } from '../account/personal-data';
import { PracticeGroup, PracticeRating } from '../models/Practice';
import { KIND_META } from './kinds';

/** Their practices, the marks they gave, and the ones they were given, without who gave them. */
export const PRACTICE_DATA: PersonalData = {
  async collect({ id }) {
    const [groups, given, received] = await Promise.all([
      PracticeGroup.find({ 'members.user': id }).select('kind title startsAt startedAt place host').lean(),
      PracticeRating.find({ from: id }).select('-from').lean(),
      // Without when each was written, which would hint at who wrote it.
      PracticeRating.find({ to: id }).select('-_id group kind scores note').lean(),
    ]);
    return { practices: groups.map(({ host, ...group }) => ({ ...group, kind: KIND_META[group.kind].label, hosted: String(host) === String(id) })), practiceMarksGiven: given, practiceMarksReceived: received };
  },
  async erase({ id }) {
    await PracticeGroup.deleteMany({ host: id, startedAt: { $exists: false } });
    await Promise.all([
      PracticeGroup.updateMany({ 'members.user': id }, { $pull: { members: { user: id } } }),
      PracticeRating.deleteMany({ $or: [{ from: id }, { to: id }] }),
    ]);
  },
};
