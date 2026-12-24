import type { CvContent, CvEntry } from './content';
import { SECTION_META } from './content';
import { isPrinted, type CvFormat } from './format';

/**
 * What a careful reader would say about a CV, without an AI and without
 * sending it anywhere. Each check looks at the same facts; a new piece of
 * advice is a new entry in `CV_CHECKS`. Pure.
 */
export interface CvFacts {
  content: CvContent;
  format: CvFormat;
  /** How many pages it came to when printed, and letters the font does not have. */
  pages: number;
  unprintable: string[];
}
export interface CvNote {
  /** `fix`: a recruiter or the college would send it back. `tip`: it would be better. */
  level: 'fix' | 'tip';
  text: string;
  /** The words it is about, when it is about particular ones. */
  about?: string;
}
type Check = (facts: CvFacts) => CvNote[];

const WEAK = /^(responsible for|worked (on|in|with)|helped|assisted|involved in|part of|participated|handled|did|was |were |tasked)/i;
const FILLER = /\b(synerg\w*|leverag(e|ed|ing)|hard[- ]?working|team player|go-getter|results?[- ]driven|passionate|dynamic|self[- ]motivated|detail[- ]oriented)\b/i;
const FIRST_PERSON = /\b(I|my|me)\b/;
const PLACEHOLDER = /\b(lorem|ipsum|xxx+|tbd|to be added|insert)\b|\[[^\]]*\]/i;

const printed = ({ content, format }: CvFacts): CvEntry[] => content.entries.filter((entry) => isPrinted(format, entry.section));
const points = (facts: CvFacts) => printed(facts).flatMap((entry) => entry.bullets.map((bullet) => bullet.text));
const short = (text: string) => (text.length > 70 ? `${text.slice(0, 67).trimEnd()}…` : text);
const firstWord = (text: string) => text.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '') ?? '';

const contact: Check = ({ content }) => [
  ...(content.contact.phone ? [] : [{ level: 'fix' as const, text: 'Add a phone number. Recruiters ring first.' }]),
  ...(content.contact.email ? [] : [{ level: 'fix' as const, text: 'Add an email address.' }]),
];
const basics: Check = (facts) => {
  const has = new Set(printed(facts).map((entry) => entry.section));
  return [
    ...(!has.has('education') && isPrinted(facts.format, 'education') ? [{ level: 'fix' as const, text: 'There is no education on it.' }] : []),
    ...(!has.has('experience') && !has.has('projects') ? [{ level: 'fix' as const, text: 'Add a job, an internship or a project. It is what they read first.' }] : []),
  ];
};
const length: Check = ({ pages, format }) =>
  pages > format.pages ? [{ level: 'fix', text: `It runs to ${pages} pages, and your college allows ${format.pages}. Leave out what matters least for this job.` }] : [];
const longPoints: Check = (facts) =>
  points(facts).filter((text) => text.length > facts.format.pointLength).map((text) => ({ level: 'fix', text: `Shorten this point: ${text.length} characters, and the limit is ${facts.format.pointLength}.`, about: short(text) }));
const placeholders: Check = (facts) =>
  points(facts).filter((text) => PLACEHOLDER.test(text)).map((text) => ({ level: 'fix', text: 'This looks unfinished.', about: short(text) }));
const letters: Check = ({ unprintable }) =>
  unprintable.length ? [{ level: 'fix', text: `These cannot be printed: ${unprintable.join(' ')}. Write them another way.` }] : [];
const empty: Check = (facts) =>
  printed(facts).filter((entry) => entry.section === 'experience' && entry.bullets.length === 0).map((entry) => ({ level: 'fix', text: 'Say what you did there. A job with no points tells them nothing.', about: short([entry.title, entry.org].filter(Boolean).join(', ')) }));
const numbers: Check = (facts) => {
  const all = points(facts);
  const bare = all.filter((text) => !/\d/.test(text));
  if (all.length < 3 || bare.length / all.length <= 0.5) return [];
  return [{ level: 'tip', text: `${bare.length} of ${all.length} points have no number in them. How many, how much, how fast, out of how many?`, about: short(bare[0]) }];
};
const weakOpenings: Check = (facts) =>
  points(facts).filter((text) => WEAK.test(text)).slice(0, 4).map((text) => ({ level: 'tip', text: 'Start with what you did, such as built, cut, led or sold.', about: short(text) }));
const filler: Check = (facts) =>
  points(facts).flatMap((text) => { const found = FILLER.exec(text); return found ? [{ level: 'tip' as const, text: `“${found[0]}” says nothing on its own. Show it instead.`, about: short(text) }] : []; }).slice(0, 3);
const firstPerson: Check = (facts) =>
  points(facts).filter((text) => FIRST_PERSON.test(text)).slice(0, 2).map((text) => ({ level: 'tip', text: 'Leave out “I” and “my”. They know it is you.', about: short(text) }));
const repeated: Check = (facts) => {
  const count = new Map<string, number>();
  for (const word of points(facts).map(firstWord).filter((entry) => entry.length > 2)) count.set(word, (count.get(word) ?? 0) + 1);
  return [...count].filter(([, times]) => times >= 3).map(([word, times]) => ({ level: 'tip', text: `${times} points start with “${word}”. Vary a couple.` }));
};
const unseen: Check = ({ content, format }) => {
  const hidden = [...new Set(content.entries.filter((entry) => !isPrinted(format, entry.section)).map((entry) => SECTION_META[entry.section].label))];
  return hidden.length ? [{ level: 'tip', text: `Your college’s format has no place for: ${hidden.join(', ')}. It is not printed.` }] : [];
};

export const CV_CHECKS: readonly Check[] = [length, contact, basics, empty, longPoints, placeholders, letters, numbers, weakOpenings, filler, firstPerson, repeated, unseen];

export const reviewCv = (facts: CvFacts, checks: readonly Check[] = CV_CHECKS): CvNote[] => {
  const notes = checks.flatMap((check) => check(facts));
  return [...notes.filter((note) => note.level === 'fix'), ...notes.filter((note) => note.level === 'tip')];
};
