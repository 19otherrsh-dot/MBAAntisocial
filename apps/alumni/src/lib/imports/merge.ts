import type { RecordFields } from '@campus/core/models/AlumniRecord';

/** What to do when someone in the file is already on the list. A new way is a new entry. Pure. */
type Merge = (current: RecordFields, incoming: RecordFields) => Partial<RecordFields>;

const MERGEABLE = ['name', 'email', 'phone', 'rollNumber', 'programme', 'department', 'gradYear', 'employer', 'jobTitle', 'industry', 'city'] as const satisfies readonly (keyof RecordFields)[];

const pick = (incoming: RecordFields, wanted: (field: (typeof MERGEABLE)[number]) => boolean) =>
  Object.fromEntries(MERGEABLE.filter((field) => incoming[field] !== '' && wanted(field)).map((field) => [field, incoming[field]])) as Partial<RecordFields>;

export const ON_MATCH = {
  fill: {
    label: 'Fill in what is missing',
    hint: 'Keeps what you have and adds what you did not.',
    merge: ((current, incoming) => pick(incoming, (field) => current[field] === '' || current[field] === undefined)) as Merge,
  },
  replace: {
    label: 'Replace with the file',
    hint: 'The file wins wherever it has something to say.',
    merge: ((current, incoming) => pick(incoming, (field) => incoming[field] !== current[field])) as Merge,
  },
  leave: { label: 'Leave them as they are', hint: 'Only new people are added.', merge: (() => ({})) as Merge },
} as const;
export type OnMatch = keyof typeof ON_MATCH;
export const ON_MATCH_IDS = Object.keys(ON_MATCH) as [OnMatch, ...OnMatch[]];
