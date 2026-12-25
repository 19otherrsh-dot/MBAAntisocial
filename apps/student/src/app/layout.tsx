import type { Metadata } from 'next';
import AppDocument, { appViewport } from '@campus/ui/AppDocument';
import Providers from '@/components/Providers';
import { APPS } from '@campus/core/apps';

export const metadata: Metadata = {
  title: {
    default: `${APPS.student.name}: one app for college`,
    template: `%s · ${APPS.student.name}`,
  },
  description:
    'Seniors to ask, notes to find, every deadline in one list, and tools made for what you study.',
  applicationName: APPS.student.name,
  robots: { index: true, follow: true },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APPS.student.name,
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
