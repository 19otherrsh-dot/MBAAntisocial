'use client';

import { createContext, Fragment, useContext, useMemo } from 'react';
import { WRITTEN_IN, type Language } from '@campus/core/i18n/languages';
import { IN_ENGLISH, sayIn, type Phrases, type Say } from '@campus/core/i18n/say';

const Words = createContext<{ language: Language; say: Say }>({ language: WRITTEN_IN, say: IN_ENGLISH });

/** The language of everything inside. Anywhere without one is in English. */
export function WordsProvider({ language, phrases, children }: { language: Language; phrases: Phrases; children: React.ReactNode }) {
  const value = useMemo(() => ({ language, say: sayIn(phrases) }), [language, phrases]);
  return <Words value={value}>{children}</Words>;
}
export const useSay = (): Say => useContext(Words).say;
/** For what is drawn outside the page it belongs to, and so has to say which language it is in. */
export const useLanguage = (): Language => useContext(Words).language;

/** Puts links and emphasis back where the translation has them: `Read the <terms>terms</terms>`. */
export function rich(text: string, parts: Record<string, (inside: string) => React.ReactNode>): React.ReactNode {
  return text.split(/(<\w+>.*?<\/\w+>)/).map((piece, index) => {
    const [, name, inside] = /^<(\w+)>(.*)<\/\1>$/.exec(piece) ?? [];
    return <Fragment key={index}>{name && parts[name] ? parts[name](inside) : piece}</Fragment>;
  });
}
