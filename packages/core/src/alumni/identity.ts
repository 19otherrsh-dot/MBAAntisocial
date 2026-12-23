import type { RecordFields } from '../models/AlumniRecord';

/**
 * Deciding whether two descriptions are the same graduate. Pure.
 *
 * College lists are untidy: names in either order, no email for half of them,
 * roll numbers that start again every year. So a match needs two things to
 * agree, and anything less certain is reported rather than merged.
 */
export type Identity = Pick<RecordFields, 'name' | 'email' | 'rollNumber' | 'programme' | 'gradYear'>;

const TITLES = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'shri', 'smt', 'miss', 'sri']);
const squash = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** `Dr. Sharma, Rahul` and `Rahul Sharma` are one name. */
export function nameKey(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word && !TITLES.has(word))
    .sort()
    .join(' ');
}

/** What to look a person up by. Stored on records, and compared with `compare` once found. */
export function keysOf(person: Identity): string[] {
  const roll = squash(person.rollNumber);
  const name = nameKey(person.name);
  return [
    ...(roll ? [`r:${roll}|${person.gradYear}`] : []),
    ...(person.email ? [`e:${person.email.toLowerCase()}`] : []),
    ...(name ? [`n:${name}|${person.gradYear}`] : []),
  ];
}

export type Likeness = 'same' | 'maybe' | 'different';

export function compare(a: Identity, b: Identity): Likeness {
  const agree = (x: string, y: string) => (x && y ? (x === y ? 'yes' : 'no') : 'unknown');
  const year = a.gradYear === b.gradYear;
  const name = nameKey(a.name) === nameKey(b.name);
  const roll = agree(squash(a.rollNumber), squash(b.rollNumber));
  const email = agree(a.email.toLowerCase(), b.email.toLowerCase());
  const programme = agree(squash(a.programme), squash(b.programme));

  // The same roll number in the same year, unless two programmes each number from 1.
  if (roll === 'yes' && year) return name || programme !== 'no' ? 'same' : 'different';
  if (email === 'yes') return name || year ? 'same' : 'maybe';
  if (name && year) {
    if (roll === 'no') return 'different';
    return programme === 'no' || email === 'no' ? 'maybe' : 'same';
  }
  return 'different';
}
