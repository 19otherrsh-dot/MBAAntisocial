import { test, expect } from '@playwright/test';
import { barriersEverywhere } from '@campus/core/testing/access';
import { authFile } from './global-setup';
import { as, dismissCelebrations, expectNoHorizontalScroll, fromMenu, open } from './helpers';

test.use({ ...as('placements'), actionTimeout: 10_000 });

const UNIT = `Interview week ${Date.now().toString(36)}`;

test('the placement office writes a lesson, tries it, and a student finds it on the path', async ({ page, browser }) => {
  await open(page, '/teaching');
  await page.getByRole('button', { name: /New unit|Write your first unit/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(UNIT);
  // For one field, so that nobody else's path changes meanwhile.
  await dialog.getByRole('button', { name: 'Management' }).click();
  await dialog.getByRole('button', { name: 'Create it' }).click();
  await expect(page.getByRole('heading', { name: UNIT })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Not on the path yet/ })).toBeDisabled();

  await page.getByRole('button', { name: 'Add a lesson' }).click();
  await dialog.getByLabel('Name').fill('The first round');
  await dialog.getByRole('button', { name: 'Create it' }).click();

  // One written by hand, which is not accepted half done.
  await page.getByRole('button', { name: /^Pick one/ }).click();
  await dialog.getByLabel('The question').fill('How long is the first round?');
  await dialog.getByRole('textbox', { name: 'The right answer' }).fill('Twenty minutes');
  await dialog.getByRole('button', { name: 'Add it' }).click();
  await expect(dialog.getByText('Give at least one wrong answer.')).toBeVisible();
  expect(await barriersEverywhere(page)).toEqual([]);
  await dialog.getByRole('textbox', { name: 'Wrong answer 1' }).fill('Two hours');
  await dialog.getByLabel(/^Why/).fill('It is short, so lead with your best.');
  await dialog.getByRole('button', { name: 'Add it' }).click();
  const questions = page.getByRole('list', { name: 'Questions' });
  await expect(questions.getByRole('listitem')).toHaveCount(1);

  // The rest from a spreadsheet, with one row that says what is wrong with it.
  await page.getByRole('button', { name: 'Paste from a spreadsheet' }).click();
  await dialog.getByLabel('Your rows').fill('You can wear anything.\tFalse\nThe panel has ___ people.\tthree\ttwelve\nNo answer here');
  await expect(dialog.getByText('Row 3: There is no answer in the second column.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Add 2 questions' }).click();
  await expect(questions.getByRole('listitem')).toHaveCount(3);
  await fromMenu(page, 'More for question 3', 'Move up');
  await expect(questions.getByRole('listitem').nth(1)).toContainText('The panel has');
  await expectNoHorizontalScroll(page);

  // As a student will see it. Nothing is counted.
  await page.getByRole('link', { name: 'Try it' }).click();
  await expect(page.getByRole('heading', { name: 'How long is the first round?' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop this lesson' }).click();
  await page.waitForURL('**/teaching/**');
  await page.getByRole('link', { name: UNIT }).click();
  await page.getByText('Not on the path yet').click();
  await expect(page.getByText('On your students’ path')).toBeVisible();

  const student = await (await browser.newContext({ storageState: authFile('meera') })).newPage();
  await open(student, '/home');
  await expect(student.getByRole('region', { name: UNIT })).toContainText('From IIM Ahmedabad');
  await student.getByRole('link', { name: 'The first round, next' }).click();
  const pick = async (name: string) => { await student.getByRole('group', { name: 'Answers' }).getByRole('button', { name, exact: true }).click(); await student.getByRole('button', { name: 'Check' }).click(); };
  await pick('Twenty minutes');
  await expect(student.getByText('It is short, so lead with your best.')).toBeVisible();
  await student.getByRole('button', { name: 'Continue' }).click();
  await pick('three');
  await student.getByRole('button', { name: 'Continue' }).click();
  await pick('False');
  await student.getByRole('button', { name: 'Continue' }).click();
  await expect(student.getByRole('heading', { name: 'Not one mistake!' })).toBeVisible();
  // What a college wrote stays at the college.
  await expect(student.getByRole('button', { name: 'Challenge a friend' })).toHaveCount(0);

  // Taken off, and it is gone from the path. She keeps what she earned.
  await page.reload();
  await expect(page.getByText('under 10 students so far')).toBeVisible();
  await fromMenu(page, 'More for this unit', 'Delete the unit');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.waitForURL('**/teaching');
  await student.getByRole('link', { name: 'Back to your path' }).click();
  await dismissCelebrations(student);
  await expect(student.getByRole('region', { name: UNIT })).toHaveCount(0);
  await student.context().close();
});

test('a student is not shown the staff’s side of it', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: authFile('meera') })).newPage();
  await open(page, '/teaching');
  await expect(page.getByRole('heading', { name: 'Institute staff only' })).toBeVisible();
  await page.context().close();
});
