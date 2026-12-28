/**
 * Finding things by the beginnings of words, inside one college.
 *
 * Whatever can be searched keeps the words it is found by, in lower case, with
 * an index that starts with the college. "mark" then finds "Marketing", in any
 * alphabet, without reading anything else. Something new to search needs a
 * `words` field made with `foundBy`, the index, and `matching` in its query.
 */

/** Said in nearly everything, so they tell nothing apart. */
const COMMON = new Set('a an and are as at be but by for from had has have how i if in into is it its me my of on or our so than that the their them then there they this to was we were what when which who why will with would you your'.split(' '));
const LONGEST = 40;
/** A long guide has about this many different words. */
const MOST = 400;
/** Enough to pin something down. More only cost time. */
const MOST_ASKED = 6;

/** Letters, numbers and the marks some alphabets write vowels with. Accents on Latin letters are left out, as people do. */
const split = (text: string): string[] =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter((word) => word.length > 1 && word.length <= LONGEST);

const wordsOf = (parts: readonly unknown[]): string[] => [...new Set(parts.flat().flatMap((part) => (typeof part === 'string' ? split(part) : [])))];

/** Every one of them, for people: "Will" and "An" are names too. */
export const everyWordIn = (parts: readonly unknown[]): string[] => wordsOf(parts).slice(0, MOST);

/** The words something is found by. */
export const wordsIn = (parts: readonly unknown[]): string[] => wordsOf(parts).filter((word) => !COMMON.has(word)).slice(0, MOST);

/** "pricing" also finds "price", and "markets" finds "marketing". Four letters are kept, or everything would match. */
const stem = (word: string): string => {
  const cut = word.replace(/(?:ies|ing|ed|s)$/, '');
  return cut.length >= 4 ? cut : word;
};

/** The beginnings to look for, for what someone typed. None for only punctuation, or a single letter. */
export function lookFor(typed: string): RegExp[] {
  const asked = [...new Set(split(typed))];
  const telling = asked.filter((word) => !COMMON.has(word));
  const wanted = (telling.length ? telling : asked).slice(0, MOST_ASKED);
  // Longest first, since the database starts from the first and it rules out the most.
  return wanted.sort((a, b) => b.length - a.length).map((word) => new RegExp(`^${stem(word)}`));
}

/** As a query. Every word of it has to be there. */
export function matching(typed: string): { words: { $all: RegExp[] } } | { _id: null } {
  const wanted = lookFor(typed);
  return wanted.length ? { words: { $all: wanted } } : { _id: null };
}

/** The field that holds them, worked out from the named ones when something is made. */
export const foundBy = (...fields: readonly string[]) => ({
  type: [String],
  select: false,
  default(this: Record<string, unknown>) { return wordsIn(fields.map((field) => this[field])); },
});
