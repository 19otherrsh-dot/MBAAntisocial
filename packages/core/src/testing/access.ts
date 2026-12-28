import { readdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/**
 * Whether people who use a keyboard, a screen reader, large text or strong
 * contrast can use a page. This finds what a machine can: roughly the obvious
 * half. The other half needs a person.
 */
const STANDARD = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** The narrowest screen the standard asks for: a phone, or a wide screen at 400%. */
export const NARROW = { width: 320, height: 640 };

/** Every page an app has, from its folders, so a new one is checked without anyone remembering. */
export function appPages(appDir: string): string[] {
  const root = path.join(appDir, 'src/app');
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => path.basename(file) === 'page.tsx')
    .map((file) => `/${path.dirname(file).split(path.sep).filter((part) => part !== '.' && !/^\(.*\)$/.test(part)).join('/')}`)
    .sort();
}

const PAGES_AT_ONCE = 12;
/** Who looks at which pages, in groups small enough for one test each. */
export function rounds<Who extends string | undefined>(pages: string[], visitorOf: (route: string) => Who): Array<{ who: Who; routes: string[]; label: string }> {
  return [...new Set(pages.map(visitorOf))].flatMap((who) => {
    const theirs = pages.filter((route) => visitorOf(route) === who);
    const groups = Array.from({ length: Math.ceil(theirs.length / PAGES_AT_ONCE) }, (_, index) => theirs.slice(index * PAGES_AT_ONCE, (index + 1) * PAGES_AT_ONCE));
    return groups.map((routes) => ({ who, routes, label: `${who ?? 'nobody signed in'}, ${routes[0]} to ${routes.at(-1)}` }));
  });
}

/** What a page says when it was given something it does not know how to say. */
const NONSENSE = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date/g;

/** What is wrong with a page as it stands, one line for each kind of thing. */
export async function barriers(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(STANDARD).analyze();
  const garbled = (await page.locator('body').innerText()).match(NONSENSE) ?? [];
  return [
    ...garbled.map((word) => `it says "${word}"`),
    ...violations.map(({ id, help, nodes }) => `${id}: ${help} (${nodes.length}) ${nodes.slice(0, 3).map(({ target, any }) => `${String(target)}${any[0]?.data?.contrastRatio ? ` (${any[0].data.fgColor} on ${any[0].data.bgColor} is ${any[0].data.contrastRatio})` : ''}`).join(' | ')}`),
  ];
}

const MOST_STOPS = 60;
/**
 * Goes through the page with the Tab key, as someone without a mouse does.
 * Every stop has to be seen, be on the screen, and lead on to another.
 */
export async function keyboardBarriers(page: Page): Promise<string[]> {
  const found = await page.evaluate(() => [...document.querySelectorAll('a[href] button, a[href] [role=button], button a[href]')].map((inner) => `two stops for one thing: ${inner.textContent?.trim().slice(0, 40)}`));
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
  let first = '';
  let last = '';
  let same = 0;
  for (let stop = 0; stop < MOST_STOPS; stop += 1) {
    await page.keyboard.press('Tab');
    const here = await page.evaluate(async () => {
      // What focus changes is only drawn, and only measurable, a frame later.
      await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      // Some controls are drawn by what surrounds an invisible input.
      const drawn = [element, element.parentElement, element.nextElementSibling, element.parentElement?.parentElement].filter((each): each is HTMLElement => each instanceof HTMLElement);
      const ringed = drawn.some((each) => { const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(each); return (outlineStyle !== 'none' && parseFloat(outlineWidth) > 0) || boxShadow !== 'none'; });
      const box = element.getBoundingClientRect();
      const name = `${element.tagName.toLowerCase()} “${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}”`;
      return { id: `${name} ${Math.round(box.x + window.scrollX)},${Math.round(box.y + window.scrollY)}`, name, ringed, parts: element.matches('input[type=date], input[type=time], input[type=datetime-local], input[type=month]'), away: box.bottom < 0 || box.top > window.innerHeight || box.right < 0 || box.left > window.innerWidth };
    });
    // Back to the browser's own controls, or to the start: the whole page has been gone through.
    if (!here || here.id === first) break;
    first ||= here.id;
    same = here.id === last ? same + 1 : 0;
    last = here.id;
    // Day, month, year, hour and minute are stops of their own within one field.
    if (same > (here.parts ? 7 : 2)) { found.push(`stuck at ${here.name}`); break; }
    // The browser marks the parts of a date field itself, where a page cannot see it.
    if (!here.ringed && !(here.parts && same > 0)) found.push(`nothing shows that focus is on ${here.name}`);
    if (here.away) found.push(`focus goes off the screen, to ${here.name}`);
  }
  return [...new Set(found)];
}

/** Whether anything is cut off or has to be dragged into view, which it must not at this width. */
export const sticksOut = (page: Page): Promise<number> => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));

/** Colours fade from one to the next, and half way is no colour anybody chose. */
const settled = (page: Page) => page.waitForTimeout(350);

/** The page in every way it is commonly seen: light, dark, and very narrow. Loaded once, since only the looks change. */
export async function barriersEverywhere(page: Page): Promise<string[]> {
  const wide = page.viewportSize()!;
  // Without gliding, so that everything is where it is going to be.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const found = (await barriers(page)).map((line) => `light: ${line}`);
  found.push(...(await keyboardBarriers(page)).map((line) => `keyboard: ${line}`));
  await page.emulateMedia({ colorScheme: 'dark' });
  await settled(page);
  found.push(...(await barriers(page)).map((line) => `dark: ${line}`));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize(NARROW);
  await settled(page);
  const over = await sticksOut(page);
  if (over > 0) found.push(`narrow: ${over}px wider than the screen`);
  found.push(...(await barriers(page)).map((line) => `narrow: ${line}`));
  await page.setViewportSize(wide);
  return found;
}
