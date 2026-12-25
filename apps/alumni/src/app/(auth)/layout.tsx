import { headers } from 'next/headers';
import Link from 'next/link';
import { APPS } from '@campus/core/apps';
import { brandForHost } from '@campus/core/branding/resolve';
import { wordsHere } from '@campus/core/i18n/server';
import AuthFrame from '@campus/ui/auth/AuthFrame';
import LanguagePicker from '@campus/ui/LanguagePicker';
import { WordsProvider } from '@campus/ui/Words';
import { Wordmark } from '@/components/Logo';
import { POINTS } from '@/components/Points';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandForHost((await headers()).get('host'));
  const { language, languages, phrases, say } = await wordsHere();
  const logo = (
    <Link href="/" aria-label={say('{app} home', { app: APPS.alumni.name })}>
      <Wordmark />
    </Link>
  );
  return (
    <WordsProvider language={language} phrases={phrases}>
      <div lang={language}>
        <AuthFrame
          logo={logo}
          brand={brand}
          picker={<LanguagePicker language={language} languages={languages} />}
          aside={{ title: say('You graduated. You did not leave.'), points: POINTS.map(({ icon, title, body }) => ({ icon, title: say(title), body: say(body) })) }}
        >
          {children}
        </AuthFrame>
      </div>
    </WordsProvider>
  );
}
