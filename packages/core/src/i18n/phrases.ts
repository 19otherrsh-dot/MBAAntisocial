import type { Language } from './languages';
import type { Phrases } from './say';

/** Loaded only for whoever reads that language. */
const PHRASES: Record<Language, () => Promise<Phrases>> = {
  en: async () => ({}),
  hi: async () => (await import('./hi')).HINDI,
};
export const phrasesIn = (language: Language): Promise<Phrases> => PHRASES[language]();
