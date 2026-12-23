import { test, expect } from '@playwright/test';
import { pretendCloudinary } from '@campus/core/testing/pretend';
import { STAND_INS_PORT } from '../playwright.config';
import { as, open } from './helpers';

test.use(as('sneha'));

test('a file far larger than the server would take is shared, and only by whoever sent it', async ({ page, browser }) => {
  await pretendCloudinary(page, STAND_INS_PORT);
  await open(page, '/resources');
  await page.getByRole('button', { name: /share|upload/i }).first().click();
  const form = page.getByRole('dialog');
  const accept = form.getByRole('button', { name: 'I accept' });
  if (await accept.isVisible()) await accept.click();
  await form.getByLabel('Title').fill('Pricing notes, the long version');
  await form.getByLabel('Course').fill('Pricing');
  await form.getByLabel('File', { exact: true }).setInputFiles({ name: 'Pricing.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(12_000_000, 1) });
  await form.getByRole('button', { name: /This is my own material/ }).click();
  const began = page.waitForResponse((response) => response.url().endsWith('/api/uploads'));
  await form.getByRole('button', { name: 'Publish' }).click();
  const { id } = await (await began).json();
  await expect(page.getByText('Shared with your campus')).toBeVisible();
  const { resources } = await (await page.request.get('/api/resources?search=pricing')).json();
  const mine = resources.find((each: { title: string }) => each.title === 'Pricing notes, the long version');
  expect(mine).toMatchObject({ fileName: 'Pricing.pdf', fileType: 'pdf' });
  expect(mine.fileUrl).toMatch(/^https:\/\/res\.cloudinary\.com\//);

  // Neither again, nor by someone else.
  const details = { title: 'Taken', course: 'Pricing', term: 'Term 1', honorCodeAffirmed: true, upload: id };
  const other = await browser.newContext(as('meera'));
  for (const request of [page.request, other.request]) expect((await request.post('/api/resources', { data: details })).status()).toBe(404);
  expect((await other.request.post(`/api/uploads/${id}`)).status()).toBe(404);
  expect((await page.request.delete(`/api/resources?id=${mine._id}`)).ok()).toBe(true);
});
