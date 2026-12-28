import type { Page, Route } from '@playwright/test';

/** What the server is made to answer. Nothing else says this, so a page that shows it has said what went wrong. */
const MARK = 'Nothing came, on purpose.';
/** What every page has around it, and who is looking. Without these there is no page to judge. */
const FRAME = /^\/api\/(auth\/|me$|me\/two-factor$|me\/unread$|game$|start$|notifications$)/;
const LONG_ENOUGH_MS = 8_000;

/**
 * Opens each page while nothing it asks for comes, and gives back the ones
 * that keep it to themselves, or go on looking as if it were on its way. A page
 * that says "nothing here yet" then is telling someone something untrue.
 *
 * The page has to come from a context without service workers, which would
 * answer for the server.
 */
export async function silences(page: Page, urls: readonly string[]): Promise<string[]> {
  const asked = new Set<string>();
  const refuse = async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() !== 'GET' || FRAME.test(pathname)) return route.continue();
    asked.add(pathname);
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'internal', message: MARK } }) });
  };
  await page.route('**/api/**', refuse);
  const found: string[] = [];
  for (const url of urls) {
    asked.clear();
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    if (asked.size === 0) continue;
    const said = await page.getByText(MARK).first().waitFor({ state: 'visible', timeout: LONG_ENOUGH_MS }).then(() => true, () => false);
    const grey = await page.locator('main .skeleton:visible').count();
    if (!said) found.push(`${url} says nothing when ${[...asked].join(', ')} does not come`);
    else if (grey > 0) found.push(`${url} says what went wrong, and looks as if it were still loading`);
  }
  await page.unroute('**/api/**', refuse);
  return found;
}
