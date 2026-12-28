import path from 'node:path';
import { test, expect } from '@playwright/test';
import { another, as, fitsTheScreen, signIn } from './support';

const EXCEL = path.join(__dirname, '../tests/fixtures/alumni-list.xlsx');

test.use(as('office'));

test('a spreadsheet goes from upload to preview to imported, and back again', async ({ page }) => {
  await page.goto('/office/import');
  await page.getByLabel('Spreadsheet').setInputFiles(EXCEL);
  await expect(page.getByRole('heading', { name: 'Match your columns' })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('0');
  await expect(page.getByLabel('Graduating year or batch')).toHaveValue('1');
  await expect(page.getByText('Not imported: Blood Group.')).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole('button', { name: 'Check the file' }).click();

  await expect(page.getByRole('heading', { name: 'What this will do' })).toBeVisible();
  await expect(page.getByText('Name is empty')).toBeVisible();
  await fitsTheScreen(page);
  const problems = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download them' }).click();
  expect((await problems).suggestedFilename()).toBe('alumni-list-to-fix.csv');
  await page.getByRole('button', { name: 'Import 2 people' }).click();
  await expect(page.getByRole('heading', { name: 'alumni-list.xlsx is in' })).toBeVisible();

  await page.goto('/office/records');
  await page.getByRole('searchbox', { name: 'Search' }).fill('Anika');
  await expect(page.getByText('anika@fixture.example')).toBeVisible();

  await page.goto('/office/import');
  await page.getByRole('button', { name: 'Open alumni-list.xlsx' }).first().click();
  await page.getByRole('button', { name: 'Undo this import' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Undo it' }).click();
  await expect(page.getByRole('heading', { name: 'alumni-list.xlsx was undone' })).toBeVisible();
  await page.goto('/office/records');
  await page.getByRole('searchbox', { name: 'Search' }).fill('Anika');
  await expect(page.getByRole('heading', { name: 'Nobody here' })).toBeVisible();
});

test('records can be added, corrected, narrowed into a segment, and deleted', async ({ page }, info) => {
  const name = `Bela ${info.project.name}`;
  await page.goto('/office/records');
  await page.getByRole('button', { name: 'Add someone' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Year graduated').fill('99');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText('Enter a year like 2015.')).toBeVisible();
  await dialog.getByLabel('Year graduated').fill('1999');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: 'More filters' }).click();
  await page.getByLabel('Graduated to').fill('2000');
  await expect(page.getByRole('status').first()).toHaveText('1 record');
  await page.getByRole('button', { name: 'Save as a segment' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(`Nineties ${info.project.name}`);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: `Nineties ${info.project.name} (1)`, exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Nobody here' })).toBeVisible();
  await page.getByRole('button', { name: `Delete the segment Nineties ${info.project.name}` }).click();
  await expect(page.getByRole('button', { name: `Nineties ${info.project.name} (0)`, exact: true })).toHaveCount(0);
});

test('an email shows who it reaches, and says so when email is not set up', async ({ page }) => {
  await page.goto('/office/email');
  await page.getByRole('button', { name: 'Write an email' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Reaches' })).toBeVisible();
  await page.getByLabel('Kind of email').selectOption({ label: 'News for members' });
  await expect(page.getByText('Reaches 0 people')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await page.getByLabel('Kind of email').selectOption({ label: 'Invite people to join' });
  await page.getByRole('button', { name: 'Send a test to me' }).click();
  await expect(page.getByText('Email is not set up on this server yet')).toBeVisible();
});

test('every office page fits the screen and has one heading', async ({ page }) => {
  for (const tab of ['', '/approvals', '/records', '/import', '/email', '/reports', '/log', '/settings']) {
    await page.goto(`/office${tab}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    await fitsTheScreen(page);
  }
});

test('closing the join page closes it', async ({ page }) => {
  const saveWith = async (open: boolean) => {
    await page.goto('/office/settings');
    await page.getByText('Let people ask to join').click();
    await expect(page.getByRole('checkbox', { name: 'Let people ask to join' })).toBeChecked({ checked: open });
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/office/settings'));
    await page.getByRole('button', { name: 'Save' }).click();
    expect((await saved).status()).toBe(200);
    await page.goto('/join/iim-ahmedabad');
  };
  await saveWith(false);
  await expect(page.getByRole('heading', { name: 'Not open for sign-ups' })).toBeVisible();
  await saveWith(true);
  await expect(page.getByRole('heading', { name: 'Join IIM Ahmedabad alumni' })).toBeVisible();
});

test('the office is locked until two-step verification is on', async ({ browser }) => {
  // A college admin can run the alumni office too, and has not set it up.
  const page = await another(browser);
  await signIn(page, 'admin@iima.ac.in');
  await page.goto('/office');
  await expect(page.getByRole('heading', { name: 'Turn on two-step verification' })).toBeVisible();
  expect((await page.request.get('/api/office/records')).status()).toBe(403);
  await page.getByRole('link', { name: 'Set it up' }).click();
  await expect(page).toHaveURL(/\/me#security$/);
  await expect(page.getByRole('button', { name: 'Set up two-step verification' })).toBeVisible();
});

test('the office’s pages are grouped, and where they are is always lit', async ({ page }) => {
  await page.goto('/office');
  const office = page.getByRole('navigation', { name: 'Alumni office' });
  await expect(office.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
  await office.getByRole('link', { name: 'People' }).click();
  await expect(page).toHaveURL(/\/office\/records$/);
  await page.getByRole('navigation', { name: 'People' }).getByRole('link', { name: 'Import' }).click();
  await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible();
  await expect(office.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'People' }).getByRole('link', { name: 'Import' })).toHaveAttribute('aria-current', 'page');
  // The plan is the admins' to look after. Someone sent the address is told so, and is not offered the page.
  await page.goto('/office/plan');
  await expect(page.getByText('Your college’s admins look after this')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'More' }).getByRole('link', { name: 'Your plan' })).toHaveCount(0);
  await fitsTheScreen(page);
});

test('the office can see how it is going, and take the figures with it', async ({ page }) => {
  await page.goto('/office');
  await page.getByRole('navigation', { name: /office/i }).getByRole('link', { name: 'Insights' }).click();
  await expect(page.getByRole('heading', { name: 'Insights' })).toBeVisible();
  const reach = page.getByRole('region', { name: 'Reach' });
  await expect(reach).toContainText('Working email');
  // Three of the four seeded members came back within a month, whatever else has happened since.
  await page.getByLabel('Period').selectOption('365');
  await expect(page.getByRole('region', { name: 'Coming back' })).toContainText('3 of 4');
  await expect(page.getByRole('region', { name: 'Events' })).toContainText('Different alumni');
  // Nobody is named.
  for (const name of ['Nandini', 'Farhan', 'Ishaan', 'Lakshmi']) await expect(page.getByRole('main')).not.toContainText(name);
  await fitsTheScreen(page);

  const file = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download' }).click();
  expect((await file).suggestedFilename()).toBe('alumni-report.csv');

  await page.getByRole('region', { name: 'By batch' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/office\/records\?state=not_joined&gradFrom=\d{4}/);
  await expect(page.getByRole('status').first()).toContainText('record');
});

test('a new office is told what to do next, and how', async ({ browser }) => {
  // The other college has one member and has not started.
  const page = await another(browser, 'otherOffice');
  await page.goto('/office');
  const steps = page.getByRole('region', { name: 'Getting started' });
  await expect(steps.getByRole('listitem')).toHaveCount(6);
  await expect(steps.getByText(/of 6 done/)).toBeVisible();
  await fitsTheScreen(page);
  await steps.getByRole('link', { name: 'Invite' }).click();
  await expect(page).toHaveURL(/\/office\/email/);

  await page.goto('/office/guide');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await fitsTheScreen(page);
  await page.goto('/office/guide#mentors');
  await expect(page.locator('#mentors')).toBeInViewport();
});
