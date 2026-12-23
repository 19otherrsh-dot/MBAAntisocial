import AlumniImport from '../models/AlumniImport';
import AlumniProfile from '../models/AlumniProfile';
import AlumniRecord from '../models/AlumniRecord';
import { daysBefore, type Share } from './span';

type Asked = 'email' | 'employer' | 'city';
const filled = (field: Asked) => ({ $sum: { $cond: [{ $gt: [`$${field}`, ''] }, 1, 0] } });

/** How much of what is known is there, and still likely to be true. */
export async function freshnessFigures(campus: string, now: Date) {
  const recent = daysBefore(now, 365);
  const [[list], members, checked, lastImport] = await Promise.all([
    // One pass over the list, however many things are asked of it.
    AlumniRecord.aggregate<Record<Asked | 'all', number>>([
      { $match: { campus } },
      { $group: { _id: null, all: { $sum: 1 }, email: filled('email'), employer: filled('employer'), city: filled('city') } },
    ]),
    AlumniProfile.countDocuments({ campus }),
    // Joining counts: they were shown what the college had, and asked to correct it.
    AlumniProfile.countDocuments({ campus, $or: [{ createdAt: { $gte: recent } }, { detailsAt: { $gte: recent } }] }),
    AlumniImport.findOne({ campus, status: 'done' }).sort({ createdAt: -1 }).select('finishedAt createdAt').lean(),
  ]);
  const ofList = (field: Asked): Share => ({ count: list?.[field] ?? 0, of: list?.all ?? 0 });
  return {
    email: ofList('email'), employer: ofList('employer'), city: ofList('city'),
    membersChecked: { count: checked, of: members } as Share,
    lastImportAt: lastImport ? (lastImport.finishedAt ?? lastImport.createdAt) : null,
  };
}
