import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.use(as('meera'));

test('a form asks before it throws away what was written, whichever way it is left', async ({ page }) => {
  await open(page, '/tasks');
  await page.getByRole('button', { name: 'Add task' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add a task' });
  const title = form.getByLabel('What needs doing?');
  const question = form.getByRole('alertdialog', { name: /What you wrote will be lost/ });

  // A word or two is quicker to type again than to be asked about.
  await title.fill('Essay');
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);

  await page.getByRole('button', { name: 'Add task' }).first().click();
  await title.fill('Finish the pricing case and send it to the group');
  await page.keyboard.press('Escape');
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Keep writing' }).click();
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('Finish the pricing case and send it to the group');
  await expect(form.getByRole('button', { name: 'Add task' })).toBeEnabled();

  // A press beside the form, by accident.
  await page.mouse.click(4, 4);
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Close it' }).click();
  await expect(form).toHaveCount(0);
});

test('a half-written post, reply or message is still there on coming back, and gone once sent', async ({ page }) => {
  await open(page, '/feed');
  await page.getByLabel('Write a post').fill('Has anyone kept last year’s');
  const first = page.getByRole('article').first();
  await first.getByRole('button', { name: /repl/i }).click();
  await first.getByPlaceholder('Say something useful').fill('I think so, let me');
  await page.goto('/resources');
  await open(page, '/feed');
  await expect(page.getByLabel('Write a post')).toHaveValue('Has anyone kept last year’s');
  await expect(page.getByLabel('Who can read it')).toBeVisible();
  await page.getByLabel('Write a post').fill('Has anyone kept last year’s pricing notes?');
  // Only for this college, since another test looks for what other colleges can see.
  await page.getByLabel('Who can read it').selectOption('campus');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: 'last year’s pricing notes?' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Write a post')).toHaveValue('');
  // The reply waits under the post it was for.
  const second = page.getByRole('article').nth(1);
  await second.getByRole('button', { name: /repl/i }).click();
  await expect(second.getByPlaceholder('Say something useful')).toHaveValue('I think so, let me');
});
