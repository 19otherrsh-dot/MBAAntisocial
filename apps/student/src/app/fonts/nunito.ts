import { Nunito } from 'next/font/google';
import localFont from 'next/font/local';

/** Rounded and friendly, for an app that is part game. */
const nunito = Nunito({ subsets: ['latin'], variable: '--font-letters', display: 'swap' });
/** Its ₹ alone, for the same reason as Inter's: see `@campus/ui/fonts/inter`. */
const rupee = localFont({
  src: './nunito-rupee.woff2',
  variable: '--font-rupee',
  weight: '200 1000',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+20B9' }],
});

export const NUNITO = `${nunito.variable} ${rupee.variable}`;
