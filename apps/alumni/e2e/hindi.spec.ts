import { test, expect, type Page } from '@playwright/test';
import { barriersEverywhere } from '@campus/core/testing/access';
import { another, fitsTheScreen } from './support';

/** Names, addresses, and what a language is called in itself. Everything else on these pages should be in Hindi. */
const FINE = /Alumni Network|English|IIM Ahmedabad|MBA|PGP|QR|[\w.@-]+@[\w.-]+|Zoya|Khan/g;

const inHindi = async (page: Page) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('heading', { name: 'आपका फिर से स्वागत है' })).toBeVisible();
};

/** Words left in English, in what is written on the page and in what is only read out. */
async function leftInEnglish(page: Page): Promise<string[]> {
  await expect(page.locator('.skeleton').first()).toBeHidden();
  const words = await page.locator('[lang=hi]').first().evaluate((part) => {
    const said = [...part.querySelectorAll('[aria-label], [placeholder], [title]')].flatMap((each) => ['aria-label', 'placeholder', 'title'].map((name) => each.getAttribute(name) ?? ''));
    return `${(part as HTMLElement).innerText}\n${said.join('\n')}`;
  });
  return words.replace(/Language \/ भाषा/g, '').replace(FINE, '').match(/[A-Za-z]{2,}/g) ?? [];
}

test('the whole way in can be read in Hindi', async ({ page }) => {
  await inHindi(page);
  await expect(page).toHaveTitle(/साइन इन करें/);
  const found: string[] = [];
  for (const url of ['/login', '/login?verified=1', '/login?reset=1', '/login?error=session_ended', '/forgot-password', '/reset-password', '/reset-password?token=anything', '/verify-email', '/claim', '/claim?token=anything', '/claim?request=anything', '/join/iim-ahmedabad', '/join/nowhere', '/invite', '/invite?token=anything-at-all-that-is-long', '/unsubscribe', '/unsubscribe?token=anything']) {
    await page.goto(url);
    found.push(...(await leftInEnglish(page)).map((word) => `${url}: ${word}`));
    await fitsTheScreen(page);
  }
  // What it answers when something is missing.
  await page.goto('/join/iim-ahmedabad');
  await page.getByRole('button', { name: 'आगे बढ़ें' }).click();
  await expect(page.getByText('ईमेल पता लिखें।')).toBeVisible();
  found.push(...(await leftInEnglish(page)).map((word) => `answers: ${word}`));
  expect(found).toEqual([]);

  // And back.
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Join IIM Ahmedabad alumni' })).toBeVisible();
});

test('someone joins in Hindi, and it is on record that they agreed in Hindi', async ({ page, browser }, { project }) => {
  // The link works once, and the page itself is looked at on a phone below.
  test.skip(project.name === 'mobile');
  const office = await another(browser, 'office');
  await office.goto('/office/records');
  await office.getByRole('searchbox', { name: 'Search' }).fill('Zoya Khan');
  await office.getByRole('button', { name: 'Get a link for Zoya Khan' }).click();
  const link = await office.getByRole('dialog').locator('code').innerText();

  await inHindi(page);
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Zoya, क्या यह आप हैं?' })).toBeVisible();
  expect(await leftInEnglish(page)).toEqual([]);
  expect(await barriersEverywhere(page)).toEqual([]);
  await page.getByRole('button', { name: 'यह मैं नहीं हूँ' }).click();
  await expect(page.getByRole('dialog')).toHaveAttribute('lang', 'hi');
  await page.getByRole('dialog').getByRole('button', { name: 'रहने दें' }).click();

  await page.getByRole('textbox', { name: 'ईमेल' }).fill(`zoya-${Date.now()}@example.com`);
  await page.getByLabel('पासवर्ड चुनें').fill('a long password');
  await page.getByRole('button', { name: 'हाँ, यह मैं हूँ। जुड़ें' }).click();
  await expect(page.getByText('आगे बढ़ने के लिए शर्तों से सहमति दें।')).toBeVisible();
  await page.getByRole('checkbox', { name: /मैं शर्तों/ }).check();
  await page.getByRole('button', { name: 'हाँ, यह मैं हूँ। जुड़ें' }).click();
  await page.waitForURL('**/home');
  const { consents } = await (await page.request.get('/api/me/export')).json();
  expect(new Set(consents.map((entry: { language: string }) => entry.language))).toEqual(new Set(['hi']));
});
