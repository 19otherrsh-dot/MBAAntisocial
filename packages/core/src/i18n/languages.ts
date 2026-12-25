/** Languages the apps can be read in. Each is named in itself, so whoever needs it can find it. */
export const LANGUAGES = {
  en: { name: 'English', locale: 'en-IN' },
  hi: { name: 'हिन्दी', locale: 'hi-IN' },
} as const satisfies Record<string, { name: string; locale: string }>;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];

/** What the apps are written in, and what is shown wherever a translation is missing. */
export const WRITTEN_IN: Language = 'en';
/** Kept in the browser, since most of what is translated comes before there is an account. */
export const LANGUAGE_COOKIE = 'language';

const isLanguage = (id: string): id is Language => id in LANGUAGES;

/** The languages switched on here, from the `LANGUAGES` setting. English always is. */
export const languagesOn = (setting: string): Language[] => [...new Set<Language>([WRITTEN_IN, ...setting.split(',').map((id) => id.trim()).filter(isLanguage)])];

/** What someone chose, as long as it is still on offer. */
export const languageFor = (chosen: string | undefined, on: readonly Language[]): Language => on.find((id) => id === chosen) ?? WRITTEN_IN;
