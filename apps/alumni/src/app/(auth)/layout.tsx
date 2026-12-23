import { headers } from 'next/headers';
import Link from 'next/link';
import { APPS } from '@campus/core/apps';
import { brandForHost } from '@campus/core/branding/resolve';
import AuthFrame from '@campus/ui/auth/AuthFrame';
import { Wordmark } from '@/components/Logo';
import { UPCOMING } from '@/components/upcoming';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandForHost((await headers()).get('host'));
  const logo = (
    <Link href="/" aria-label={`${APPS.alumni.name} home`}>
      <Wordmark />
    </Link>
  );
  return (
    <AuthFrame logo={logo} brand={brand} aside={{ title: 'You graduated. You did not leave.', points: UPCOMING }}>
      {children}
    </AuthFrame>
  );
}
