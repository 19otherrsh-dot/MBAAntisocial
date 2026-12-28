import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.use(as('meera'));

/** There is no live connection in these tests, as there is none until its keys are set. */
test('two people talking see each other’s words without reloading, in a message and in a room', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const theirs = await browser.newContext(as('priya'));
  const priya = await theirs.newPage();
  const { conversations } = await (await page.request.get('/api/messages')).json();
  const { _id: peer } = conversations.find(({ user }: { user: { name: string } }) => user.name.startsWith('Priya')).user;
  await open(page, `/messages?peer=${peer}`);
  const me = (await (await page.request.get('/api/me')).json()).user.id;
  await open(priya, `/messages?peer=${me}`);

  const run = Date.now();
  await priya.getByPlaceholder('Write a message').fill(`Free at six? ${run}`);
  await priya.getByRole('button', { name: 'Send', exact: true }).click();
  const heard = page.getByText(`Free at six? ${run}`);
  await expect(heard.last()).toBeVisible({ timeout: 12_000 });
  await page.getByPlaceholder('Write a message').fill(`Yes. Library? ${run}`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(priya.getByText(`Yes. Library? ${run}`).last()).toBeVisible({ timeout: 12_000 });
  // Read as it was seen, so nothing is left waiting.
  await expect.poll(async () => (await (await page.request.get('/api/me/unread')).json()).messages, { timeout: 12_000 }).toBe(0);
  // Said once each, however often it was asked about.
  await expect(page.locator('main').getByText(`Free at six? ${run}`)).toHaveCount(1);

  const room = await (await page.request.post('/api/rooms', { data: { title: `Pricing, ${run}`, topic: 'Pricing', durationHours: 3 } })).json();
  const id = room._id;
  await Promise.all([open(page, `/rooms/${id}`), open(priya, `/rooms/${id}`)]);
  await page.getByPlaceholder('Message the room').fill(`Question four first ${run}`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(priya.getByText(`Question four first ${run}`)).toBeVisible({ timeout: 12_000 });
  await theirs.close();
});
