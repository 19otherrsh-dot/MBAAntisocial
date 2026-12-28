import { Inter, JetBrains_Mono } from 'next/font/google';
import localFont from 'next/font/local';
import type { Viewport } from 'next';
import './base.css';

/*
 * Self-hosted at build time by next/font, so there is no render-blocking
 * request to a font CDN and no layout shift when the face swaps in.
 */
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap', axes: ['opsz'] });
/*
 * Inter's ₹ alone, 2 KB. Google keeps the sign with a few hundred accented
 * letters, so one price on a page would otherwise fetch 131 KB.
 */
const rupee = localFont({
  src: './fonts/inter-rupee.woff2',
  variable: '--font-rupee',
  weight: '100 900',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+20B9' }],
});
// For codes and links to copy, which few pages have. Fetched by those that do.
const jetbrainsMono = JetBrains_Mono({
  preload: false,
  subsets: ['latin'],
  variable: '--font-mono-jet',
  display: 'swap',
  weight: ['400', '500', '600'],
});

export const appViewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf9f6' },
    { media: '(prefers-color-scheme: dark)', color: '#100f14' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/**
 * Applies the stored theme before first paint. Inlined and run synchronously
 * in <head>: doing this in React would paint the default palette first and
 * flash the wrong theme on every load.
 */
const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored);
    }
  } catch (e) {}
})();
`;

/** The page every app starts from: fonts, colours, and the stored theme. */
export default function AppDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${rupee.variable} ${jetbrainsMono.variable}`}>
      {/* eslint-disable-next-line @next/next/no-head-element -- this is a root layout, kept outside `app/` to be shared */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {process.env.NEXT_PUBLIC_STAGING === '1' && (
          <div className="staging-strip" role="note">
            Staging. Test data only; nothing here is real.
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
