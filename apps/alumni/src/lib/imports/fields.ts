import type { RecordFields } from '@campus/core/models/AlumniRecord';
import { gradYearOf } from '@campus/core/alumni/batch';

/**
 * What a column of an uploaded list can fill, how colleges tend to name it,
 * and how its contents are tidied. A new field is a new entry. Pure, and used
 * in the browser to guess the columns as well as on the server to read them.
 */
type Read<T> = { value: T } | { problem: string };

interface FieldRule<T> {
  label: string;
  required?: boolean;
  /** Headings it is recognised by, squashed to letters and digits. */
  known: readonly string[];
  read(text: string): Read<T>;
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const words = (max: number) => (text: string): Read<string> => ({ value: tidy(text).slice(0, max) });

/** RAHUL SHARMA and rahul sharma become Rahul Sharma; McKenzie is left alone. */
function readName(text: string): Read<string> {
  const name = tidy(text).slice(0, 80);
  if (!/\p{L}/u.test(name)) return { problem: 'No name' };
  const shouting = name === name.toUpperCase() || name === name.toLowerCase();
  return { value: shouting ? name.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()) : name };
}

function readEmail(text: string): Read<string> {
  // The first of several, and without a `mailto:` a spreadsheet may have added.
  const email = text.trim().toLowerCase().replace(/^mailto:/, '').split(/[\s;,]+/)[0];
  return /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email) && email.length <= 200 ? { value: email } : { problem: `“${tidy(text).slice(0, 60)}” is not an email address` };
}

function readPhone(text: string): Read<string> {
  // Excel turns long numbers into 9.87654321E+9.
  const phone = /^\d(\.\d+)?e\+?\d+$/i.test(text.trim()) ? String(Number(text)) : tidy(text).replace(/\.0$/, '');
  const digits = phone.replace(/\D/g, '');
  return /^[\d\s()+./-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15 ? { value: phone.slice(0, 30) } : { problem: `“${phone.slice(0, 30)}” is not a phone number` };
}

function readYear(text: string): Read<number> {
  const year = gradYearOf(text);
  return year && year >= 1900 && year <= new Date().getUTCFullYear() + 6 ? { value: year } : { problem: `“${tidy(text).slice(0, 30)}” is not a graduating year` };
}

export const FIELDS = {
  name: { label: 'Name', required: true, known: ['name', 'fullname', 'studentname', 'alumniname', 'alumnusname', 'candidatename', 'firstname', 'givenname'], read: readName },
  lastName: { label: 'Last name, if separate', known: ['lastname', 'surname', 'familyname'], read: words(80) },
  gradYear: { label: 'Graduating year or batch', required: true, known: ['gradyear', 'graduationyear', 'graduatingyear', 'yearofgraduation', 'yearofpassing', 'passingyear', 'passoutyear', 'passedout', 'batch', 'classof', 'class', 'year', 'batchyear'], read: readYear },
  email: { label: 'Email', known: ['email', 'emailid', 'emailaddress', 'mail', 'mailid', 'personalemail', 'primaryemail'], read: readEmail },
  phone: { label: 'Phone', known: ['phone', 'mobile', 'phonenumber', 'mobilenumber', 'mobileno', 'phoneno', 'contact', 'contactnumber', 'contactno', 'whatsapp'], read: readPhone },
  rollNumber: { label: 'Roll number', known: ['rollnumber', 'rollno', 'roll', 'enrolmentnumber', 'enrollmentnumber', 'enrollmentno', 'enrolmentno', 'registrationnumber', 'registrationno', 'regno', 'studentid', 'pgpid'], read: words(60) },
  programme: { label: 'Programme', known: ['programme', 'program', 'course', 'degree'], read: words(120) },
  department: { label: 'Department or major', known: ['department', 'dept', 'branch', 'major', 'specialisation', 'specialization', 'discipline', 'stream'], read: words(120) },
  employer: { label: 'Employer', known: ['employer', 'company', 'organisation', 'organization', 'currentcompany', 'currentemployer', 'companyname', 'currentorganisation', 'currentorganization'], read: words(160) },
  jobTitle: { label: 'Job title', known: ['jobtitle', 'title', 'designation', 'role', 'position', 'currentrole', 'currentdesignation'], read: words(160) },
  industry: { label: 'Industry', known: ['industry', 'sector', 'domain'], read: words(80) },
  city: { label: 'City', known: ['city', 'location', 'currentcity', 'currentlocation', 'place'], read: words(80) },
} as const satisfies Record<string, FieldRule<string> | FieldRule<number>>;

export type FieldId = keyof typeof FIELDS;
export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];
export const REQUIRED = FIELD_IDS.filter((id) => 'required' in FIELDS[id]);
/** Which column fills each field, by position. */
export type Mapping = Partial<Record<FieldId, number>>;

const squash = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Exact headings first, then ones that merely contain a known one, e.g. `Email (personal)`. */
export function guessMapping(headers: readonly string[]): Mapping {
  const headings = headers.map(squash);
  const taken = new Set<number>();
  const mapping: Mapping = {};
  const claim = (id: FieldId, fits: (heading: string, known: string) => boolean) => {
    if (mapping[id] !== undefined) return;
    for (const known of FIELDS[id].known) {
      const at = headings.findIndex((heading, index) => heading && !taken.has(index) && fits(heading, known));
      if (at >= 0) {
        mapping[id] = at;
        taken.add(at);
        return;
      }
    }
  };
  for (const id of FIELD_IDS) claim(id, (heading, known) => heading === known);
  // Short words are too common to look for inside others: `year` is in `yearofbirth`.
  for (const id of FIELD_IDS) claim(id, (heading, known) => known.length >= 5 && heading.includes(known));
  return mapping;
}

export type ReadRow = { fields: RecordFields; notes: string[] } | { problem: string };

/** One row as a record. Without a name and a year there is nobody to speak of; anything else unreadable is left out and noted. */
export function readRow(cells: readonly string[], mapping: Mapping): ReadRow {
  const values: Partial<Record<FieldId, string | number>> = {};
  const notes: string[] = [];
  for (const id of FIELD_IDS) {
    const rule: FieldRule<string | number> = FIELDS[id];
    const column = mapping[id];
    const text = column === undefined ? '' : (cells[column] ?? '').trim();
    if (!text) {
      if (rule.required) return { problem: `${rule.label} is empty` };
      continue;
    }
    const result = rule.read(text);
    if ('value' in result) values[id] = result.value;
    else if (rule.required) return { problem: result.problem };
    else notes.push(`${rule.label} left out: ${result.problem}`);
  }
  const { lastName, ...rest } = values;
  // Joined as written: RAHUL is only shouting once SHARMA is beside it.
  const whole = readName(`${cells[mapping.name!]} ${lastName ?? ''}`);
  return {
    fields: {
      email: '', phone: '', rollNumber: '', programme: '', department: '', employer: '', jobTitle: '', industry: '', city: '',
      ...rest,
      name: 'value' in whole ? whole.value : String(values.name),
    } as RecordFields,
    notes,
  };
}
