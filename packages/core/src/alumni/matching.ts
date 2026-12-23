import AlumniRecord, { type IAlumniRecord } from '../models/AlumniRecord';
import { compare, keysOf, type Identity } from './identity';

/**
 * Finding someone on the college's list. `proof` is an address they have shown
 * is theirs; `likely` is details that agree, which anyone who knows the person
 * could type, so it helps a human decide and never lets anyone in by itself.
 */
export type Match = { strength: 'proof' | 'likely'; record: IAlumniRecord } | null;

export async function findOnList(campus: string, person: Identity, emailIsTheirs: boolean): Promise<Match> {
  const candidates = await AlumniRecord.find({ campus, keys: { $in: keysOf(person) }, claimedBy: { $exists: false } }).limit(50).lean<IAlumniRecord[]>();
  const email = person.email.toLowerCase();
  const byEmail = candidates.filter((record) => email && record.email === email);
  // One address on several lines (a family's, a department's) proves none of them.
  if (emailIsTheirs && byEmail.length === 1) return { strength: 'proof', record: byEmail[0] };
  const ranked = candidates
    .map((record) => ({ record, likeness: compare(person, record) }))
    .filter(({ likeness }) => likeness !== 'different')
    .sort((a, b) => Number(b.likeness === 'same') - Number(a.likeness === 'same'));
  return ranked.length ? { strength: 'likely', record: ranked[0].record } : null;
}
