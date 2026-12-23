/**
 * Company names are typed by people, so the same employer arrives a dozen
 * ways. Reducing a name to a key lets questions, offers, contacts, and visits
 * about one employer meet on one page without forcing anyone to pick from a
 * list. Pure and import-free: the browser builds links with it too.
 *
 * Changing these rules changes stored keys, so it needs a migration that
 * re-keys existing records (see `20261223000100-company-keys.cjs`).
 */
const LEGAL_WORDS = /\b(pvt|private|ltd|limited|inc|llp|llc|co|company|group|india)\b/g;

/** Names that share no spelling with their short form. Both sides are keys. */
const ALIASES: Readonly<Record<string, string>> = {
  bostonconsulting: 'bcg',
  hindustanunilever: 'hul',
  procterandgamble: 'pandg',
  proctergamble: 'pandg',
  tataconsultancyservices: 'tcs',
  jpmorganchase: 'jpmorgan',
  jpmc: 'jpmorgan',
  americanexpress: 'amex',
  goldmansachs: 'goldman',
  ernstandyoung: 'ey',
  pricewaterhousecoopers: 'pwc',
  larsenandtoubro: 'landt',
  mahindraandmahindra: 'mandm',
  adityabirlacapital: 'abcapital',
};

export function companyKeyOf(name: string): string {
  const key = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(LEGAL_WORDS, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    // "Bain & Company" loses its "company" above; the dangling "and" goes too.
    .replace(/( |^)and$/, '')
    .replace(/ /g, '');
  // `hasOwn`, because a company called "Constructor" must not find a method.
  return Object.hasOwn(ALIASES, key) ? ALIASES[key] : key;
}

export function companyHref(name: string): string {
  return `/companies/${companyKeyOf(name)}`;
}
