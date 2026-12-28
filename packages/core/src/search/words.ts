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

/** The words something is found by. */
export const wordsIn = (parts: readonly unknown[]): string[] =>
  [...new Set(parts.flat().flatMap((part) => (typeof part === 'string' ? split(part) : [])))].filter((word) => !COMMON.has(word)).slice(0, MOST);

/** "pricing" also finds "price", and "markets" finds "marketing". Four letters are kept, or everything would match. */
const stem = (word: string): string => {
  const cut = word.replace(/(?:ies|ing|ed|s)$/, '');
  return cut.length >= 4 ? cut : word;
};

/** What to look for, for what someone typed. Every word of it has to be there. */
export function matching(typed: string): { words: { $all: RegExp[] } } | { _id: null } {
  const asked = [...new Set(split(typed))];
  const telling = asked.filter((word) => !COMMON.has(word));
  const wanted = (telling.length ? telling : asked).slice(0, MOST_ASKED);
  // Only punctuation, or a single letter: nothing is like it.
  if (wanted.length === 0) return { _id: null };
  // Longest first, since the database starts from the first and it rules out the most.
  return { words: { $all: wanted.sort((a, b) => b.length - a.length).map((word) => new RegExp(`^${stem(word)}`)) } };
}

/** The field that holds them, worked out from the named ones when something is made. */
export const foundBy = (...fields: readonly string[]) => ({
  type: [String],
  select: false,
  default(this: Record<string, unknown>) { return wordsIn(fields.map((field) => this[field])); },
});
