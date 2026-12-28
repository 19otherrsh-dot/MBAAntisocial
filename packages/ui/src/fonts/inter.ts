import { Inter } from 'next/font/google';
import localFont from 'next/font/local';

/** The typeface for apps that do not bring their own: plain, and easy to read small. */
const inter = Inter({ subsets: ['latin'], variable: '--font-letters', display: 'swap', axes: ['opsz'] });
/*
 * Inter's ₹ alone, 2 KB. Google keeps the sign with a few hundred accented
 * letters, so one price on a page would otherwise fetch 131 KB.
 */
const rupee = localFont({
  src: './inter-rupee.woff2',
  variable: '--font-rupee',
  weight: '100 900',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+20B9' }],
});

export const INTER = `${inter.variable} ${rupee.variable}`;
