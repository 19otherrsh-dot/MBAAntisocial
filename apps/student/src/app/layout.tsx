import type { Metadata } from 'next';
import AppDocument, { appViewport } from '@campus/ui/AppDocument';
import Providers from '@/components/Providers';

export const metadata: Metadata = {
  title: {
    default: 'MBAAntisocial — the operating layer for B-school',
    template: '%s · MBAAntisocial',
  },
  description:
    'Book mock interviews with actual seniors, track every deadline, and find your batch’s notes. One app instead of nine group chats.',
  applicationName: 'MBAAntisocial',
  robots: { index: true, follow: true },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Antisocial',
  },
};

export const viewport = appViewport;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppDocument>
      <Providers>{children}</Providers>
    </AppDocument>
  );
}
