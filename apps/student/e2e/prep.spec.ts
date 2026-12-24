import { test, expect, type Browser, type Page } from '@playwright/test';
import { PDFParse } from 'pdf-parse';
import { authFile, type AccountName } from './global-setup';
import { as, expectNoHorizontalScroll, open } from './helpers';

/** Phase 7's promises, from the screen: a CV written once and sent, four people marking each other, cards that come back. */
const PHONE = { width: 390, height: 800 };

async function another(browser: Browser, name: AccountName): Promise<Page> {
  return (await browser.newContext({ storageState: authFile(name) })).newPage();
}
/** Pages that worked on a wide screen have to fit a narrow one too. */
async function fitsAPhone(page: Page) {
  const before = page.viewportSize()!;
  await page.setViewportSize(PHONE);
  await expectNoHorizontalScroll(page);
  await page.setViewportSize(before);
}

test.describe('as Arjun', () => {
  test.use(as('arjun'));

  test('a CV is written once, tailored, checked against a job, printed, and sent with a referral', async ({ page }) => {
    await open(page, '/cv');
    await page.getByRole('region', { name: 'Work experience' }).getByRole('button', { name: 'Add a job or internship' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Role').fill('Operations lead');
    await dialog.getByLabel('Company').fill('Northfield Mills');
    await dialog.getByLabel('Point 1', { exact: true }).fill('Cut inventory by ₹90 lakh across 4 depots');
    await dialog.getByRole('button', { name: 'Another point' }).click();
    await dialog.getByLabel('Point 2', { exact: true }).fill('Ran the office cricket team');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Northfield Mills')).toBeVisible();
    await fitsAPhone(page);

    // It is there after a reload, so it was really saved.
    await open(page, '/cv');
    await expect(page.getByText('Cut inventory by ₹90 lakh across 4 depots')).toBeVisible();

    await page.getByRole('tab', { name: 'Versions' }).click();
    await page.getByRole('button', { name: 'New version' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill('Supply chain');
    await page.getByRole('dialog').getByLabel('For which roles').selectOption({ label: 'Operations' });
    await page.getByRole('button', { name: 'Make it' }).click();
    await expect(page.getByRole('heading', { name: 'Supply chain' })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Ran the office cricket team' }).uncheck();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('region', { name: 'Before you send it' }).getByRole('status')).toContainText('to fix');
    await expect(page.getByText('There is no education on it.')).toBeVisible();
    await fitsAPhone(page);

    await page.getByLabel('Job description').fill('We need a planner for our supply chain team. You will manage inventory, work with vendors on procurement, and report in Excel each week to the head of operations.');
    await page.getByRole('button', { name: 'Compare' }).click();
    await expect(page.getByRole('list', { name: 'On your CV', exact: true })).toContainText('Inventory');
    await expect(page.getByRole('list', { name: 'Not on your CV' })).toContainText('Excel');

    const file = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download PDF' }).click();
    const parser = new PDFParse({ data: await (await import('node:fs/promises')).readFile(await (await file).path()) });
    const { text } = await parser.getText().finally(() => parser.destroy());
    expect(text).toContain('₹90 lakh');
    expect(text).not.toContain('cricket');

    await page.goto('/referrals');
    await page.getByRole('article', { name: /Associate Product Manager/ }).getByRole('button', { name: 'Ask for a referral' }).click();
    await page.getByLabel('CV to send').selectOption({ label: 'Supply chain, from your CV studio' });
    await page.getByLabel('Why are you right for this?').fill('I ran four depots and learned to say no to most requests, politely.');
    await page.getByRole('button', { name: 'Send request' }).click();
    await page.waitForURL('**/referrals?view=mine');
    await expect(page.getByText('Supply chain.pdf')).toBeVisible();
  });
});

test('four students complete a rated group discussion', async ({ browser }) => {
  test.setTimeout(120_000);
  const names = ['devansh', 'meera', 'arjun', 'sneha'] as const;
  const [host, ...others] = await Promise.all(names.map((name) => another(browser, name)));
  await open(host, '/practice');
  await host.getByRole('button', { name: 'Set one up' }).first().click();
  const dialog = host.getByRole('dialog');
  await dialog.getByLabel('Topic').selectOption('own');
  await dialog.getByLabel('Your topic').fill('Exams should be open book');
  await dialog.getByLabel('Where').fill('Room 12');
  await dialog.getByRole('button', { name: 'Set it up' }).click();
  await host.waitForURL(/\/practice\/[0-9a-f]{24}/);
  await expect(host.getByText('Come back within half an hour')).toBeVisible();
  // It was set for an hour from now. Bring it forward.
  await host.getByRole('button', { name: 'Change' }).click();
  await host.getByRole('dialog').getByLabel('Starts').fill(await host.evaluate(() => { const at = new Date(Date.now() + 5 * 60_000); return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }));
  await host.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(host.getByRole('button', { name: 'Start the clock' })).toBeDisabled();

  await open(others[0], '/practice');
  await others[0].getByRole('link', { name: /Exams should be open book/ }).click();
  await expect(others[0].getByText('Join to see where it is.')).toBeVisible();
  for (const page of others) {
    await open(page, new URL(host.url()).pathname);
    await page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(page.getByText('Room 12')).toBeVisible();
    await page.getByRole('button', { name: 'I am here' }).click();
    await expect(page.getByText('Waiting for Devansh Shah to start.')).toBeVisible();
  }
  // The others arriving shows up by itself.
  await expect(host.getByText('Enough of you are here.')).toBeVisible();
  await host.getByRole('button', { name: 'Start the clock' }).click();
  await expect(host.getByRole('timer')).toContainText(/^[12]:\d\d$/);
  await expect(others[2].getByRole('timer')).toBeVisible();
  await fitsAPhone(others[2]);
  await host.getByRole('button', { name: 'Finish early' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'Finish' }).click();

  for (const [i, page] of [host, ...others].entries()) {
    const form = page.getByRole('region', { name: 'How did they do?' });
    await expect(form.getByRole('group')).toHaveCount(3);
    await expect(form.getByRole('button', { name: 'Send marks' })).toBeDisabled();
    for (const line of await form.getByRole('radiogroup').all()) await line.getByRole('radio', { name: '4 out of 5' }).click();
    if (i === 0) {
      await fitsAPhone(page);
      for (const box of await form.getByRole('textbox').all()) await box.fill('Slow down a little.');
    }
    await form.getByRole('button', { name: 'Send marks' }).click();
    if (i < 3) await expect(page.getByText(/Your marks appear when everyone has given theirs/)).toBeVisible();
  }
  const feedback = others[2].getByRole('region', { name: 'What they thought' });
  await expect(feedback).toContainText('From 3 people.');
  await expect(feedback).toContainText('4 / 5');
  await expect(feedback).toContainText('Slow down a little.');
  await expect(feedback).not.toContainText('Devansh');
  await Promise.all([host, ...others].map((page) => page.context().close()));
});

test.describe('as Sneha', () => {
  test.use(as('sneha'));

  test('cards are studied from the keyboard, and a panel’s question becomes one', async ({ page }) => {
    await open(page, '/cards');
    await page.getByRole('button', { name: 'Add Finance: what every panel asks' }).click();
    await expect(page.getByRole('region', { name: 'Your decks' }).getByRole('article', { name: 'Finance: what every panel asks' })).toBeVisible();
    await fitsAPhone(page);
    await page.getByRole('link', { name: 'Start' }).click();
    await expect(page.getByRole('button', { name: 'Show the answer' })).toBeFocused();
    const left = async () => Number((await page.getByText(/^\d+ left$/).textContent())!.split(' ')[0]);
    const before = await left();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /Knew it/ })).toBeVisible();
    await page.keyboard.press('3');
    await expect.poll(left).toBe(before - 1);
    // Forgotten, it goes to the back rather than away.
    await page.getByRole('button', { name: 'Show the answer' }).click();
    await page.getByRole('button', { name: /Forgot/ }).click();
    await expect(page.getByRole('button', { name: 'Show the answer' })).toBeVisible();
    expect(await left()).toBe(before - 1);

    await page.goto('/intel');
    await page.getByRole('button', { name: 'Make a flashcard' }).first().click();
    await page.getByRole('dialog').getByLabel('Your answer').fill('Segment first, then size.');
    await page.getByRole('dialog').getByRole('button', { name: 'Add card' }).click();
    await expect(page.getByText('Card added')).toBeVisible();
  });

  test('a deck is written, pasted into, and shared', async ({ page }) => {
    await open(page, '/cards');
    await page.getByRole('button', { name: 'New deck' }).click();
    await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('My metrics');
    await page.getByText('Share it with your college').click();
    await page.getByRole('button', { name: 'Make it' }).click();
    await expect(page.getByRole('heading', { name: 'My metrics' })).toBeVisible();
    await page.getByRole('button', { name: 'Add cards' }).first().click();
    await page.getByRole('tab', { name: 'Paste many' }).click();
    await page.getByLabel('One card to a line').fill('CAC :: Cost to win a customer\nLTV :: What one is worth\nnothing');
    await expect(page.getByText('1 line without an answer will be left out.')).toBeVisible();
    await page.getByRole('button', { name: 'Add 2 cards' }).click();
    await expect(page.getByRole('list', { name: 'Cards' }).getByRole('listitem')).toHaveCount(2);
    await expect(page.getByText('shared with your college')).toBeVisible();
    await fitsAPhone(page);
  });

  test('she sees her own list, and the season plan points at what is missing', async ({ page }) => {
    await open(page, '/season');
    const ready = page.getByRole('region', { name: 'Are you ready?' });
    await expect(ready.getByRole('link', { name: 'Have a CV ready to send (done)' })).toBeVisible();
    await expect(ready).toContainText('never who');
  });
});

test.describe('as the placement office', () => {
  test.use(as('placements'));

  test('staff see how ready the batch is without a name or a small number, and set the CV format', async ({ page }) => {
    await open(page, '/campus');
    const readiness = page.getByRole('region', { name: 'Ready for placements' });
    await expect(readiness).toContainText('Has a CV');
    for (const name of ['Sneha', 'Meera', 'Arjun']) await expect(readiness).not.toContainText(name);
    await fitsAPhone(page);

    await page.goto('/cv');
    await page.getByRole('button', { name: 'College format' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: 'Print Interests' }).uncheck();
    await dialog.getByLabel('What to call Work experience').fill('Industry');
    await dialog.getByLabel('Your own rules').fill('No photographs, please.');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('No photographs, please.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Industry' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Interests' })).toHaveCount(0);
  });
});
