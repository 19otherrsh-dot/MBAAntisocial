import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import { pretendRazorpay } from '@campus/core/testing/pretend';
import { STAND_INS_PORT } from '../playwright.config';
import { authFile } from './global-setup';
import { as, expectNoHorizontalScroll, open, setUpTwoStep } from './helpers';

/** Phase 8's promise, from the screen: a college moves from its trial to a paid plan without anyone's help. */
const PLATFORM = '@platform';
const COLLEGE = 'IIM Ahmedabad';
/** Prices and accounts outlive a run, because the platform is not part of the demo. */
async function afresh() {
  const db = mongoose.connection.db!;
  await Promise.all([
    ...['platformbillings', 'offerings', 'collegeplans'].map((name) => db.collection(name).deleteMany({})),
    ...['paymentaccounts', 'billingprofiles', 'payments', 'refunds', 'invoices'].map((name) => db.collection(name).deleteMany({ campus: PLATFORM })),
    db.collection('institutes').updateOne({ key: COLLEGE }, { $set: { plan: 'pilot', limited: false }, $unset: { pilot: 1 } }),
  ]);
}
test.beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  await afresh();
});
test.afterAll(async () => {
  await afresh();
  await mongoose.disconnect();
});
test.use({ ...as('devansh'), actionTimeout: 10_000 });
const section = (page: Page, name: string) => page.getByRole('tablist', { name: 'Billing section' }).getByRole('tab', { name });
async function fitsAPhone(page: Page) {
  const before = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 800 });
  await expectNoHorizontalScroll(page);
  await page.setViewportSize(before);
}

test('prices are set on screen, and a college goes from trial to paid by itself, online and by transfer', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await open(page, '/platform?tab=billing');
  await setUpTwoStep(page, '/platform?tab=billing');
  await expect(page.getByText('Nobody is being charged')).toBeVisible();
  await page.getByRole('button', { name: 'Start charging' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start charging' }).click();
  await expect(page.getByText('Fill in what your invoices say first.')).toBeVisible();

  await section(page, 'Payments').click();
  await page.getByLabel('Key ID').fill('rzp_test_platform1');
  await page.getByLabel('Key secret').fill('not-a-real-secret');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Razorpay account' }).locator('code')).toHaveCount(2);
  await page.getByLabel('Registered name').fill('Platform Private Limited');
  await page.getByLabel('Address', { exact: true }).fill('2 Tech Park, Pune');
  await page.getByLabel('State').selectOption({ label: 'Maharashtra' });
  await page.getByLabel('Invoice numbers start with').fill('MB');
  await page.getByLabel('GSTIN').fill('27AAPFU0939F1ZV');
  await page.getByLabel('SAC code for plans').fill('998439');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('New receipts use this')).toBeVisible();
  await fitsAPhone(page);

  await section(page, 'Bank and rules').click();
  await page.getByLabel('Account name').fill('Platform Private Limited');
  await page.getByLabel('Account number').fill('123456789012');
  await page.getByLabel('IFSC').fill('hdfc0001234');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  await fitsAPhone(page);

  await section(page, 'Prices').click();
  await page.getByRole('button', { name: 'Add a price' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name', { exact: true }).fill('Both apps');
  await form.getByLabel('Price for a year, ₹').fill('1,00,000.50');
  await form.getByRole('button', { name: 'Add it' }).click();
  await expect(form.getByText('Whole rupees only.')).toBeVisible();
  await form.getByLabel('Price for a year, ₹').fill('1,00,000');
  await form.getByRole('button', { name: 'Add it' }).click();
  await expect(page.getByRole('article', { name: 'Both apps' })).toContainText('₹1,18,000 with GST');
  await fitsAPhone(page);
  await page.getByRole('button', { name: 'Start charging' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start charging' }).click();
  await expect(page.getByText(/^Charging since/)).toBeVisible();

  // The college's side. Its trial ran out a while ago.
  await mongoose.connection.db!.collection('institutes').updateOne({ key: COLLEGE }, { $set: { pilot: { startedAt: new Date(Date.now() - 60 * 86_400_000), weeks: 8, goals: { joined: 50, returned: 50, answered: 50 } } } });
  const admin = await (await browser.newContext({ storageState: authFile('admin') })).newPage();
  await pretendRazorpay(admin, STAND_INS_PORT);
  await open(admin, '/admin?tab=plan');
  await setUpTwoStep(admin, '/admin?tab=plan');
  await expect(admin.getByRole('heading', { name: /^Your trial ended on/ })).toBeVisible({ timeout: 25_000 });
  await fitsAPhone(admin);

  await admin.getByRole('button', { name: 'Choose Both apps' }).click();
  const buy = admin.getByRole('dialog');
  await buy.getByLabel('Invoice made out to').fill('IIMA Trust');
  await buy.getByLabel('Address').fill('Vastrapur, Ahmedabad');
  await buy.getByLabel('State').selectOption({ label: 'Gujarat' });
  await buy.getByRole('button', { name: 'Get the invoice' }).click();
  const waiting = admin.getByRole('region', { name: 'Waiting for your transfer' });
  await expect(waiting).toContainText('123456789012');
  await fitsAPhone(admin);
  await waiting.getByRole('button', { name: 'Proforma invoice' }).click();
  await expect(admin.getByRole('heading', { name: 'Proforma invoice' })).toBeVisible();
  await expect(admin.getByText('GST at 18%')).toBeVisible();
  await fitsAPhone(admin);
  await admin.goBack();

  // They would rather pay online after all.
  await admin.getByRole('button', { name: 'Choose again' }).click();
  await admin.getByRole('button', { name: 'Choose Both apps' }).click();
  await expect(buy.getByLabel('Invoice made out to')).toHaveValue('IIMA Trust');
  await buy.getByLabel('How will you pay?').selectOption('online');
  await buy.getByRole('button', { name: 'Pay ₹1,18,000' }).click();
  await admin.waitForURL('**/pay/*');
  await expect(admin.getByText('Platform Private Limited').first()).toBeVisible();
  await fitsAPhone(admin);
  await admin.getByRole('button', { name: 'Pay ₹1,18,000' }).click();
  await admin.getByRole('button', { name: 'Pay at the bank' }).click();
  await admin.waitForURL('**/admin?tab=plan');
  await expect(admin.getByRole('heading', { name: /^Both apps until/ })).toBeVisible();
  await admin.getByRole('link', { name: /Tax invoice MBI/ }).click();
  await expect(admin.getByText('IIMA Trust')).toBeVisible();
  await expect(admin.getByText('IGST')).toBeVisible();
  await fitsAPhone(admin);

  await page.reload();
  await expect(page.getByRole('row', { name: new RegExp(COLLEGE) })).toContainText('Paid');
  await section(page, 'Payments').click();
  await expect(page.getByRole('row', { name: /IIMA Trust/ })).toContainText('₹1,18,000');

  // Nobody else at the college gets near it.
  const student = await browser.newContext({ storageState: authFile('sneha') });
  for (const path of ['/api/college-plan', '/api/platform/billing', '/api/platform/billing/payments']) expect((await student.request.get(path)).status(), path).toBe(403);
  await admin.context().close();
  await student.close();
});

test('a transfer is matched, and the plan starts', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await mongoose.connection.db!.collection('collegeplans').updateMany({}, { $set: { terms: [] }, $unset: { endsAt: 1 } });
  const admin = await (await browser.newContext({ storageState: authFile('admin') })).newPage();
  await open(admin, '/admin?tab=plan');
  await admin.getByRole('button', { name: 'Choose Both apps' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Get the invoice' }).click();
  await expect(admin.getByRole('region', { name: 'Waiting for your transfer' })).toBeVisible();

  await open(page, '/platform?tab=billing');
  const bill = page.getByRole('article', { name: COLLEGE });
  await bill.getByRole('button', { name: 'Send tax invoice first' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send it' }).click();
  await expect(bill.getByText(/^Invoice MBI.* sent$/)).toBeVisible();
  await fitsAPhone(page);
  await bill.getByRole('button', { name: /has arrived/ }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Transfer reference').fill('UTR0099');
  await form.getByLabel('Tax they kept back, ₹').fill('10000');
  await expect(form.getByText('Your bank should then show ₹1,08,000.')).toBeVisible();
  await form.getByRole('button', { name: 'Start their plan' }).click();
  await expect(page.getByRole('row', { name: new RegExp(COLLEGE) })).toContainText('Paid');
  await admin.reload();
  await expect(admin.getByRole('heading', { name: /^Both apps until/ })).toBeVisible();
  await admin.context().close();
});
