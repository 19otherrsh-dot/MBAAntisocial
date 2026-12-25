import { test, expect } from '@playwright/test';
import { firstVisit } from '@campus/core/testing/cold-start';
import { another, fitsTheScreen } from './support';

/** Each project joins as someone else, because a link works once. */
const ON_LIST = { desktop: 'Aditi Joshi', mobile: 'Manav Khanna' } as Record<string, string>;

test('someone on the list goes from their link to finding their batch in under a minute', async ({ page, browser }, info) => {
  const name = ON_LIST[info.project.name];
  const office = await another(browser, 'office');
  await office.goto('/office/records');
  await office.getByRole('searchbox', { name: 'Search' }).fill(name);
  await office.getByRole('button', { name: `Get a link for ${name}` }).click();
  const link = await office.getByRole('dialog').locator('code').innerText();

  const started = Date.now();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: `Is this you, ${name.split(' ')[0]}?` })).toBeVisible();
  await fitsTheScreen(page);
  for (const box of await page.getByRole('checkbox').all()) await expect(box).not.toBeChecked();
  await page.getByLabel('Choose a password').fill('a long password');
  await page.getByRole('button', { name: 'Yes, that’s me. Join' }).click();
  await expect(page.getByText('Agree to the terms to continue.')).toBeVisible();
  await page.getByRole('checkbox', { name: /I agree to the terms/ }).check();
  await page.getByRole('checkbox', { name: 'Show me in the alumni directory' }).check();
  await page.getByRole('button', { name: 'Yes, that’s me. Join' }).click();
  await page.waitForURL('**/home');
  await expect(page.getByText('a weekend on campus')).toBeVisible();
  expect(Date.now() - started).toBeLessThan(60_000);
  await page.goto('/directory');
  await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();

  // The same link does not let a second person in.
  const stranger = await another(browser);
  await stranger.goto(link);
  await expect(stranger.getByText('This link has already been used')).toBeVisible();
});

test('someone not on the list asks to join, the office approves, and they are in', async ({ page, browser }, info) => {
  const name = `Omkar ${info.project.name === 'mobile' ? 'Bhide' : 'Apte'}`;
  const email = `omkar-${Date.now()}@example.com`;
  await page.goto('/join/iim-ahmedabad');
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('Year you graduated')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Year you graduated').fill('2018');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your request is in' })).toBeVisible();

  const office = await another(browser, 'office');
  await office.goto('/office/approvals');
  await office.getByRole('button', { name: `Approve ${name}` }).click();
  const link = await office.getByRole('dialog').locator('code').innerText();

  await page.goto(link);
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByLabel('Choose a password').fill('a long password');
  await page.getByRole('checkbox', { name: /I agree to the terms/ }).check();
  await page.getByRole('button', { name: 'Yes, that’s me. Join' }).click();
  await page.waitForURL('**/home');
  await expect(page.getByRole('heading', { name: 'Hello, Omkar' })).toBeVisible();
  // They did not agree to be listed.
  await page.goto('/me');
  await expect(page.getByRole('checkbox', { name: 'Show me in the alumni directory' })).not.toBeChecked();
});

test('batchmates are asked whether they know someone', async ({ browser }, info) => {
  const page = await another(browser, info.project.name === 'mobile' ? 'nandini' : 'farhan');
  await page.goto('/home');
  const card = page.getByRole('region', { name: 'Do you know them?' });
  await expect(card.getByText('Vivek Sood')).toBeVisible();
  await expect(card.getByText('vivek@example.com')).toHaveCount(0);
  await card.getByRole('button', { name: 'Yes, I know them' }).click();
  await expect(card).toHaveCount(0);
});

test('the page behind the QR code opens even when it is what wakes the server', async ({ baseURL }, { project }) => {
  test.skip(project.name === 'mobile');
  expect(await firstVisit(Number(new URL(baseURL!).port) + 90, '/join/iim-ahmedabad')).toBe(200);
});
