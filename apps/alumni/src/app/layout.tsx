import type { Metadata } from 'next';
import { APPS } from '@campus/core/apps';
import { brandCss } from '@campus/core/branding/palette';
import AppDocument, { appViewport } from '@campus/ui/AppDocument';
import BrandStyle from '@campus/ui/BrandStyle';
import { INTER } from '@campus/ui/fonts/inter';
import { ThemeProvider } from '@campus/ui/theme';
import { ToastProvider } from '@campus/ui/Toast';

const { name } = APPS.alumni;

export const metadata: Metadata = {
  title: { default: name, template: `%s · ${name}` },
  description: 'Stay in touch with your batch, your college, and the students who came after you.',
  applicationName: name,
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Alumni' },
};

export const viewport = appViewport;

/** This app's own colour. A college's comes later in the page, and wins. */
const OWN_COLOUR = '#0f6b5c';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppDocument typeface={INTER}>
      <BrandStyle css={brandCss(OWN_COLOUR)} />
      <ThemeProvider>
        <ToastProvider>{children}</ToastProvider>
      </ThemeProvider>
    </AppDocument>
  );
}
