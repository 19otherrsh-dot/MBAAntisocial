import { cookies } from 'next/headers';
import { env } from '../env';
import { LANGUAGE_COOKIE, languageFor, type Language } from './languages';
import { phrasesIn } from './phrases';
import { sayIn } from './say';

/** The language of whoever is asking. The cookie is only looked at where there is a choice. */
export const languageHere = async (): Promise<Language> =>
  env.languages.length > 1 ? languageFor((await cookies()).get(LANGUAGE_COOKIE)?.value, env.languages) : env.languages[0];

/** Everything a page needs to speak it. */
export async function wordsHere() {
  const language = await languageHere();
  const phrases = await phrasesIn(language);
  return { language, languages: env.languages, phrases, say: sayIn(phrases) };
}
