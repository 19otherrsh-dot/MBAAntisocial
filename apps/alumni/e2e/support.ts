import { expect, type Browser, type Page } from '@playwright/test';
import { authFile, PASSWORD, type AccountName } from './global-setup';

/** Use in a `test.use(...)` to run as a seeded account without signing in. */
export const as = (name: AccountName) => ({ storageState: authFile(name) });

/** Someone else, on their own device. */
export async function another(browser: Browser, name?: AccountName): Promise<Page> {
  return (await browser.newContext(name ? as(name) : { storageState: { cookies: [], origins: [] } })).newPage();
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/home');
}

export async function fitsTheScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), page.url()).toBeLessThanOrEqual(0);
}
