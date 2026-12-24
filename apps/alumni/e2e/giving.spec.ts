import { test, expect, type Page } from '@playwright/test';
import { haveRazorpay, pretendRazorpay } from './money';
import { another, fitsTheScreen } from './support';

/** Fundraising, from the screen: a college gets ready, an alum gives, the bank gives by itself, and the tax department gets its list. */
const section = (page: Page, name: string) => page.getByRole('tablist', { name: 'Section' }).getByRole('tab', { name });

async function ready(office: Page, auto = false) {
  await haveRazorpay(office);
  await office.goto('/office/giving');
  await section(office, 'Set-up').click();
  await office.getByLabel('Your college’s PAN').fill('AAATI1234F');
  await office.getByLabel('Approval number for tax deductions').fill('AAATI1234F20214');
  const byBank = office.getByRole('checkbox', { name: /Let donors’ banks/ });
  if (auto !== (await byBank.isChecked())) await office.getByText('Let donors’ banks send regular gifts').click();
  await office.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(office.getByText('Saved')).toBeVisible();
}
async function openAppeal(office: Page, title: string) {
  await section(office, 'Appeals').click();
  await office.getByRole('button', { name: 'New appeal' }).click();
  const form = office.getByRole('dialog');
  await form.getByLabel('What it is for').fill(title);
  await form.getByLabel('Target, ₹').fill('100000');
  await form.getByLabel('Amounts to suggest, ₹').fill('1000, 5000');
  await form.getByLabel('Kind of gift').selectOption({ label: 'For one purpose' });
  await form.getByRole('button', { name: 'Save as a draft' }).click();
  await office.getByRole('button', { name: `Open ${title}` }).click();
  await office.getByRole('dialog').getByRole('button', { name: 'Open it' }).click();
  await expect(office.getByRole('article', { name: title }).getByText('Open', { exact: true })).toBeVisible();
}
/** What the law asks of a donor who wants a certificate. */
async function details(page: Page, { claim = true } = {}) {
  await page.getByRole('group', { name: 'Are you an Indian citizen?' }).getByText('Yes', { exact: true }).click();
  if (!claim) return;
  if (!(await page.getByRole('checkbox', { name: /certificate for a tax deduction/ }).isChecked())) await page.getByText('I want a certificate for a tax deduction').click();
  const keep = page.getByRole('checkbox', { name: /Use the one from last time/ });
  if (!(await keep.isVisible())) await page.getByLabel('PAN', { exact: true }).fill('abcde1234f');
  await page.getByLabel('Address', { exact: true }).fill('4 Hill Road');
  await page.getByLabel('Town or city').fill('Pune');
}
async function payAtBank(page: Page) {
  await page.waitForURL('**/pay/*');
  await fitsTheScreen(page);
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await page.getByRole('button', { name: 'Pay at the bank' }).click();
  await page.waitForURL('**/gifts');
}

test('an alum gives, is thanked with a receipt, and can come off the list; the college sees it all but the number', async ({ browser }, { project }) => {
  test.setTimeout(120_000);
  const title = `Observatory ${project.name}`;
  const office = await another(browser, 'office');
  await ready(office);
  await fitsTheScreen(office);
  const [sample] = await Promise.all([office.waitForEvent('popup'), office.getByRole('button', { name: 'See a sample receipt' }).click()]);
  await expect(sample.getByText('Test. No money was paid')).toBeVisible();
  await expect(sample.getByText(/section 133/)).toBeVisible();
  await openAppeal(office, title);
  await fitsTheScreen(office);

  // Someone new to giving, on each size of screen: the form remembers people.
  const [who, fullName] = project.name === 'mobile' ? (['farhan', 'Farhan Ali'] as const) : (['nandini', 'Nandini Rao'] as const);
  const page = await another(browser, who);
  await pretendRazorpay(page);
  await page.goto('/home');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Give' }).click();
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByText('Be the first to give')).toBeVisible();
  await fitsTheScreen(page);

  // Nothing is assumed: it asks before it takes anything.
  await page.getByRole('button', { name: 'Give', exact: true }).click();
  await expect(page.getByText('Enter an amount.')).toBeVisible();
  await expect(page.getByText('Choose one.')).toHaveCount(2);
  // The choices work from the keyboard.
  await page.getByRole('radio', { name: '₹1,000' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByLabel('Or another amount, ₹')).toHaveValue('5000');
  await page.getByText('Show my name', { exact: true }).click();
  await details(page);
  await page.getByLabel('PAN', { exact: true }).fill('12341234');
  await page.getByRole('button', { name: 'Give ₹5,000' }).click();
  await expect(page.getByText(/That does not look like a PAN/)).toBeVisible();
  await page.getByLabel('PAN', { exact: true }).fill('abcde1234f');
  await page.getByRole('button', { name: 'Give ₹5,000' }).click();
  await payAtBank(page);
  await expect(page.getByText('Thank you for giving ₹5,000')).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole('region', { name: `Gift to ${title}` }).getByRole('link', { name: /Donation receipt/ }).click();
  await expect(page.getByRole('heading', { name: 'Donation receipt' })).toBeVisible();
  await expect(page.getByText('PAN ••••••234F')).toBeVisible();
  await expect(page.getByText(/Form 114/)).toBeVisible();
  await fitsTheScreen(page);

  await page.goto('/giving');
  await page.getByRole('link', { name: title }).click();
  const wall = page.getByRole('region', { name: 'With thanks to' });
  await expect(wall).toContainText(fullName);
  await expect(page.getByText('1 person so far')).toBeVisible();
  await expect(page.getByText('A batch appears here once 5 of its people have given.')).toBeVisible();
  await page.goto('/gifts');
  await page.getByRole('region', { name: `Gift to ${title}` }).getByRole('button', { name: 'Take my name off the list' }).click();
  await expect(page.getByRole('region', { name: `Gift to ${title}` }).getByRole('button', { name: 'Show my name on the list' })).toBeVisible();

  await section(office, 'Gifts').click();
  const row = office.getByRole('row', { name: new RegExp(`${fullName}.*${title}`, 's') });
  await expect(row).toContainText('PAN ••••••234F');
  await fitsTheScreen(office);

  // A cheque, on paper, with a receipt like any other.
  await office.getByRole('button', { name: 'Record a gift' }).click();
  const form = office.getByRole('dialog');
  await form.getByLabel('Appeal').selectOption({ label: title });
  await form.getByLabel('Amount, ₹').fill('2,500');
  await form.getByLabel('Cheque or transfer number').fill('004512');
  await form.getByRole('group', { name: 'Is the donor an Indian citizen?' }).getByText('Yes', { exact: true }).click();
  await form.getByLabel('Donor’s name').fill('Old Friend');
  await form.getByText('Keep it private', { exact: true }).click();
  await fitsTheScreen(office);
  await form.getByRole('button', { name: 'Record it' }).click();
  await expect(office.getByRole('row', { name: new RegExp(`Old Friend.*${title}`, 's') })).toContainText('Missing');

  await section(office, 'Tax statement').click();
  await expect(office.getByText('Missing tax details')).toBeVisible();
  await fitsTheScreen(office);
  const [file] = await Promise.all([office.waitForEvent('download'), office.getByRole('button', { name: 'Rows for Form 113' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^form-113-\d{4}-\d{2}\.csv$/);

  // Another college's office finds nothing.
  const other = await another(browser, 'otherOffice');
  await other.goto('/office/giving');
  await expect(other.getByLabel('Your college’s PAN')).toHaveValue('');
});

test('a bank sends a regular gift by itself until it is told to stop', async ({ browser }, { project }) => {
  test.setTimeout(90_000);
  const title = `Scholarship ${project.name}`;
  const office = await another(browser, 'office');
  await ready(office, true);
  await openAppeal(office, title);

  const page = await another(browser, 'lakshmi');
  await pretendRazorpay(page);
  await page.goto('/giving');
  await page.getByRole('link', { name: title }).click();
  await page.getByLabel('Or another amount, ₹').fill('500');
  await page.getByText('Regularly').click();
  await expect(page.getByText('₹500 a month, until you stop it.')).toBeVisible();
  await page.getByText('Keep it private', { exact: true }).click();
  await details(page);
  await fitsTheScreen(page);
  await page.getByRole('button', { name: 'Give ₹500' }).click();
  await page.waitForURL('**/pay/*');
  await expect(page.getByText('Your bank will ask you to agree')).toBeVisible();
  await payAtBank(page);
  const promise = page.getByRole('region', { name: `Promise to ${title}` });
  await expect(promise).toContainText('Your bank sends the next one around');
  await expect(promise).toContainText('Given once');
  await fitsTheScreen(page);

  await section(office, 'Promises').click();
  await expect(office.getByRole('row', { name: new RegExp(title) })).toContainText('By their bank');
  await fitsTheScreen(office);

  await promise.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop it' }).click();
  await expect(promise.getByText('Stopped')).toBeVisible();
});

test('a promise for later is kept from the reminder, and a foreign gift is turned away kindly', async ({ browser }, { project }) => {
  test.setTimeout(90_000);
  const title = `Garden ${project.name}`;
  const office = await another(browser, 'office');
  await ready(office);
  await openAppeal(office, title);
  const page = await another(browser, 'ishaan');
  await pretendRazorpay(page);
  await page.goto('/giving');
  await page.getByRole('link', { name: title }).click();
  await page.getByLabel('Or another amount, ₹').fill('750');
  await page.getByRole('group', { name: 'Are you an Indian citizen?' }).getByText('No', { exact: true }).click();
  await expect(page.getByText('Not from here, we are sorry')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give ₹750' })).toBeDisabled();
  await details(page, { claim: false });
  await page.getByText('Promise for later').click();
  await page.getByLabel('First gift on').fill(new Date(Date.now() + 3 * 86_400_000).toLocaleDateString('en-CA'));
  await expect(page.getByText('Nothing is taken now.')).toBeVisible();
  await page.getByText('Keep it private', { exact: true }).click();
  await page.getByRole('button', { name: 'Promise it' }).click();
  await expect(page.getByText('We will remind you when it is due.')).toBeVisible();
  await page.goto('/gifts');
  const promise = page.getByRole('region', { name: `Promise to ${title}` });
  await promise.getByRole('button', { name: 'Give ₹750 now' }).click();
  await payAtBank(page);
  await expect(promise).toContainText('1 of 1 given');
  await expect(promise.getByText('Kept', { exact: true })).toBeVisible();
});
