import { headers } from 'next/headers';
import Link from 'next/link';
import { CalendarClock, Library, ShieldCheck } from 'lucide-react';
import AuthFrame from '@campus/ui/auth/AuthFrame';
import { brandForHost } from '@campus/core/branding/resolve';
import { Wordmark } from '@/components/brand/Logo';
import { APPS } from '@campus/core/apps';

const ASIDE = {
  title: 'The tools your batch is already using, minus eight of them',
  points: [
    {
      icon: <CalendarClock size={16} />,
      title: 'Real availability, not a cold DM',
      body: 'Seniors publish slots. You book one, and both sides fill in a rubric afterwards.',
    },
    {
      icon: <Library size={16} />,
      title: 'Notes from people you know',
      body: 'Search your own batch’s material by course, professor, and term — with version history.',
    },
    {
      icon: <ShieldCheck size={16} />,
      title: 'Scoped to your campus',
      body: 'Your feed, your seniors, your deadlines. Nothing leaks across schools.',
    },
  ],
};

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandForHost((await headers()).get('host'));
  const logo = (
    <Link href="/" aria-label={`${APPS.student.name} home`}>
      <Wordmark size={26} />
    </Link>
  );
  return (
    <AuthFrame logo={logo} brand={brand} aside={ASIDE}>
      {children}
    </AuthFrame>
  );
}
