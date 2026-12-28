import { expect, type Page } from '@playwright/test';
import * as OTPAuth from 'otpauth';
import { authFile, type AccountName } from './global-setup';

export const PASSWORD = 'seedpassword123';

/** Use in a `test.use(...)` to run as a seeded account without signing in. */
export const as = (name: AccountName) => ({ storageState: authFile(name) });

/** Opens a signed-in page and waits until the app is live. */
export async function open(page: Page, path = '/home') {
  await page.goto(path);
  await waitForApp(page);
  await dismissCelebrations(page);
}

/**
 * Waits until the signed-in shell is live: it says so once the page has
 * hydrated and the account is here, so clicks after this have handlers.
 */
export async function waitForApp(page: Page) {
  await expect(page.locator('[data-ready]')).toBeAttached();
  // React can hold a hidden copy of part of the page for a moment before it
  // swaps it in. `getByLabel` finds hidden things, so wait until it is gone.
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}

/** Clears any celebration screens queued on arrival (a streak milestone, say). */
export async function dismissCelebrations(page: Page) {
  for (let i = 0; i < 4; i += 1) {
    const button = page.getByRole('button', { name: 'CONTINUE', exact: true });
    if (!(await button.isVisible().catch(() => false))) return;
    await button.click();
  }
}

/** Chooses something behind the three dots. */
export async function fromMenu(page: Page, label: string, item: string | RegExp) {
  await page.getByRole('button', { name: label }).first().click();
  await page.getByRole('menuitem', { name: item }).click();
}

/** Against the screen itself: on a phone, `innerWidth` grows with a page that is too wide, and hides it. */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The current authenticator code for a setup key, as a phone app would show it. */
export function totpNow(base32: string): string {
  return new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(base32), digits: 6, period: 30, algorithm: 'SHA1' }).generate();
}

/** From a locked page: turns two-step verification on, comes back, and unlocks it for this session. */
export async function setUpTwoStep(page: Page, path: string) {
  // Another file may have done this already, and what it unlocked lasts longer than a run.
  if ((await (await page.request.get('/api/me/two-factor')).json()).enabled) return;
  await expect(page.getByRole('heading', { name: 'Turn on two-step verification' })).toBeVisible();
  await page.getByRole('link', { name: 'Set it up' }).click();
  await page.waitForURL('**/profile#security');
  await page.getByRole('button', { name: 'Set up two-step verification' }).click();
  await page.getByRole('button', { name: 'Show my code' }).click();
  const key = (await page.getByLabel('Setup key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Six-digit code').fill(totpNow(key));
  await page.getByRole('button', { name: 'Turn on' }).click();
  const items = page.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem');
  await expect(items).toHaveCount(10);
  const codes = await items.allTextContents();
  await page.getByRole('button', { name: 'I’ve saved them' }).click();

  // The app code was just used, so a recovery code stands in.
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Confirm it’s you' })).toBeVisible();
  await page.getByLabel('Code from your app, or a recovery code').fill(codes[0]);
  await page.getByRole('button', { name: 'Continue' }).click();
}
