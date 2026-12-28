import { test, expect, type Page } from '@playwright/test';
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

/** A real picture, drawn by the browser, wider than it is tall. */
const photo = (page: Page) =>
  page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 });
    canvas.getContext('2d')!.fillRect(200, 100, 700, 600);
    return canvas.toDataURL('image/png').split(',')[1];
  });

test('a profile picture is made small before it is sent, shown everywhere, and can be taken away', async ({ page }) => {
  await pretendCloudinary(page, STAND_INS_PORT);
  await open(page, '/profile');
  const buffer = Buffer.from(await photo(page), 'base64');
  const began = page.waitForRequest((request) => request.url().endsWith('/api/uploads') && request.method() === 'POST');
  await page.getByLabel('Your picture').setInputFiles({ name: 'IMG_2041.PNG', mimeType: 'image/png', buffer });
  expect((await began).postDataJSON()).toMatchObject({ kind: 'avatar', name: 'picture.jpg' });
  await expect(page.getByRole('button', { name: 'Change picture' })).toBeVisible();
  const { user } = await (await page.request.get('/api/me')).json();
  expect(user.image).toMatch(/^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/.*w_256.*avatars\//);

  // Only ever a picture we hold. An address of someone's own could be used to see who looks.
  await page.request.patch('/api/me', { data: { image: 'https://tracker.example/pixel.png', bio: 'Second year.' } });
  expect((await (await page.request.get('/api/me')).json()).user.image).toBe(user.image);

  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add a picture' })).toBeVisible();
  expect((await (await page.request.get('/api/me')).json()).user.image).toBe('');
  // Something that is not a picture is refused before anything is sent.
  await page.getByLabel('Your picture').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByText('We could not open that picture. Try a JPEG or PNG.')).toBeVisible();
});
