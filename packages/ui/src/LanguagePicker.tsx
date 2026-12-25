'use client';

import { useRouter } from 'next/navigation';
import { LANGUAGE_COOKIE, LANGUAGES, type Language } from '@campus/core/i18n/languages';
import styles from './ui.module.css';

const A_YEAR = 60 * 60 * 24 * 365;

function remember(id: Language) {
  document.cookie = `${LANGUAGE_COOKIE}=${id}; path=/; max-age=${A_YEAR}; samesite=lax${window.location.protocol === 'https:' ? '; secure' : ''}`;
}

/** Each language under its own name, and in its own voice for a screen reader. Nothing to show where there is only one. */
export default function LanguagePicker({ language, languages }: { language: Language; languages: readonly Language[] }) {
  const router = useRouter();
  if (languages.length < 2) return null;
  const choose = (id: Language) => {
    remember(id);
    router.refresh();
  };
  return (
    <div className={styles.languages} role="group" aria-label="Language / भाषा">
      {languages.map((id) => (
        <button key={id} type="button" lang={id} aria-pressed={id === language} onClick={() => choose(id)}>{LANGUAGES[id].name}</button>
      ))}
    </div>
  );
}
