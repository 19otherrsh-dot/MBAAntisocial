import type { Metadata, Viewport } from 'next';
import AppDocument, { appViewport } from '@campus/ui/AppDocument';
import Providers from '@/components/Providers';
import { APPS } from '@campus/core/apps';
import { NUNITO } from './fonts/nunito';
import './play.css';

export const metadata: Metadata = {
  // For addresses that others read, such as the picture shown with a link. A host that knows its own fills it in.
  ...(process.env.APP_URL ? { metadataBase: new URL(process.env.APP_URL) } : {}),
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

export const viewport: Viewport = {
  ...appViewport,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#13111d' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppDocument typeface={NUNITO}>
      <Providers>{children}</Providers>
    </AppDocument>
  );
}
