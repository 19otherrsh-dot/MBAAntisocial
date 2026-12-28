import type { Page } from '@playwright/test';

/**
 * What a page downloads the first time, compressed. Most students are on a
 * phone and pay for their data, so each kind has a ceiling. Raise one only for
 * something worth waiting for: 100 KB is half a second on slow 4G.
 */
export const HEAVIEST_KB = { script: 260, style: 40, font: 90 } as const;
type Kind = keyof typeof HEAVIEST_KB;

const KIND_OF: ReadonlyArray<[RegExp, Kind]> = [[/\.js$/, 'script'], [/\.css$/, 'style'], [/\.woff2$/, 'font']];

/** One line for each kind of thing the page on screen has too much of. */
export async function tooHeavy(page: Page): Promise<string[]> {
  await page.waitForLoadState('networkidle');
  const files = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => ({ path: new URL(entry.name).pathname, bytes: (entry as PerformanceResourceTiming).encodedBodySize })));
  const total = { script: 0, style: 0, font: 0 };
  for (const { path, bytes } of files) {
    const kind = KIND_OF.find(([ending]) => ending.test(path))?.[1];
    if (kind) total[kind] += bytes / 1024;
  }
  return (Object.keys(total) as Kind[]).filter((kind) => total[kind] > HEAVIEST_KB[kind]).map((kind) => `${new URL(page.url()).pathname} fetches ${Math.round(total[kind])} KB of ${kind}, and ${HEAVIEST_KB[kind]} is the most`);
}
