import { test, expect, type Page, type Request } from '@playwright/test';
import { pretendCloudinary } from './money';
import { another } from './support';

/** Everything the server sends to a page while `visit` runs. */
async function received(page: Page, visit: () => Promise<void>): Promise<string> {
  const bodies: Array<Promise<string>> = [];
  // `requestfinished`, because the body of an answer the page walked away from never arrives.
  const listen = async (request: Request) => { if (!request.url().includes('/_next/')) bodies.push(request.response().then((response) => response!.text()).catch(() => '')); };
  page.on('requestfinished', listen);
  await visit();
  await page.waitForLoadState('networkidle');
  page.off('requestfinished', listen);
  return (await Promise.all(bodies)).join('\n');
}

test('a hidden phone, email and employer reach nobody, on any page', async ({ browser }) => {
  const HIDDEN = ['98200 33333', 'ishaan@example.com', 'Quiet Capital'];
  const page = await another(browser, 'nandini');
  const office = await another(browser, 'office');
  for (const who of [page, office]) {
    const seen = await received(who, async () => {
      await who.goto('/directory');
      await who.getByRole('searchbox', { name: 'Search' }).fill('Ishaan');
      await expect(who.getByRole('status').first()).toHaveText('1 person');
      await who.getByRole('link', { name: /Ishaan Gupta/ }).click();
      await expect(who.getByRole('heading', { name: 'Ishaan Gupta' })).toBeVisible();
      await who.goto('/home');
      await who.goto('/chapters');
    });
    expect(seen).toContain('Ishaan Gupta');
    for (const value of HIDDEN) expect(seen, value).not.toContain(value);
  }
  await page.goto('/directory');
  await page.getByRole('searchbox', { name: 'Search' }).fill('Quiet Capital');
  await expect(page.getByRole('heading', { name: 'Nobody matches that' })).toBeVisible();
});

test('a phone shared with a batch is seen by that batch only', async ({ browser }) => {
  const page = await another(browser, 'farhan');
  const lakshmi = await another(browser, 'lakshmi');
  for (const [who, sees] of [[page, true], [lakshmi, false]] as const) {
    await who.goto('/directory');
    await who.getByRole('link', { name: /Nandini Rao/ }).click();
    await expect(who.getByRole('heading', { name: 'Nandini Rao' })).toBeVisible();
    await expect(who.getByText('98200 11111')).toHaveCount(sees ? 1 : 0);
  }
});

test('changing who sees something takes effect at once', async ({ browser }) => {
  const page = await another(browser, 'lakshmi');
  const nandini = await another(browser, 'nandini');
  await page.goto('/me');
  const choose = async (label: string) => {
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/profile') && response.request().method() === 'PATCH');
    await page.getByLabel('Phone', { exact: true }).last().selectOption({ label });
    expect((await saved).status()).toBe(200);
  };
  const phone = async () => {
    await nandini.goto('/directory');
    await nandini.getByRole('link', { name: /Lakshmi Menon/ }).click();
    await expect(nandini.getByRole('heading', { name: 'Lakshmi Menon' })).toBeVisible();
    return nandini.getByText('98200 44444').count();
  };
  await choose('All alumni and college staff');
  expect(await phone()).toBe(1);
  await choose('Only me');
  expect(await phone()).toBe(0);
});

test('nothing crosses between colleges', async ({ browser }) => {
  const page = await another(browser, 'leela');
  const seen = await received(page, async () => {
    for (const path of ['/home', '/directory', '/chapters']) await page.goto(path).then(() => page.waitForLoadState('networkidle'));
  });
  expect(seen).toContain('Leela Thomas');
  for (const value of ['Nandini', 'Farhan', 'library wing', 'Fintech', 'Vivek']) expect(seen, value).not.toContain(value);

  const nandini = await another(browser, 'nandini');
  const { people } = (await (await nandini.request.get('/api/directory')).json());
  const { posts } = (await (await nandini.request.get('/api/feed')).json());
  const theirOffice = await another(browser, 'office');
  const { records } = (await (await theirOffice.request.get('/api/office/records')).json());
  expect((await page.request.get(`/api/people/${people[0].id}`)).status()).toBe(404);
  expect((await page.request.patch(`/api/feed/${posts[0].id}`, { data: { action: 'like', liked: true } })).status()).toBe(404);

  const ourOffice = await another(browser, 'otherOffice');
  expect((await ourOffice.request.delete(`/api/office/records/${records[0].id}`)).status()).toBe(404);
  expect((await ourOffice.request.post(`/api/office/records/${records[0].id}`, { data: { send: false } })).status()).toBe(404);
  // And a member is not the office.
  for (const path of ['overview', 'records', 'requests', 'imports', 'emails', 'posts', 'audit', 'segments', 'qr']) expect((await nandini.request.get(`/api/office/${path}`)).status(), path).toBe(403);
});

test('a post reaches the college, can be answered, and can be taken back', async ({ browser }, info) => {
  const text = `Looking for a flat in Pune (${info.project.name})`;
  const page = await another(browser, 'ishaan');
  await page.goto('/home');
  await page.getByLabel('Share something').fill(text);
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByText(text)).toBeVisible();

  const lakshmi = await another(browser, 'lakshmi');
  await lakshmi.goto('/home');
  const post = lakshmi.getByRole('article').filter({ hasText: text });
  await post.getByRole('button', { name: 'Like' }).click();
  await expect(post.getByRole('button', { name: '1 like' })).toHaveAttribute('aria-pressed', 'true');
  await post.getByRole('button', { name: 'Reply' }).click();
  await post.getByLabel('Write a reply').fill('I know a place');
  await post.getByLabel('Write a reply').press('Enter');
  await expect(post.getByText('I know a place')).toBeVisible();

  await page.reload();
  await page.getByRole('article').filter({ hasText: text }).getByRole('button', { name: 'More for this post' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(text)).toHaveCount(0);
});

test('people can join a chapter and take a copy of their data', async ({ browser }) => {
  const page = await another(browser, 'nandini');
  // Another test makes Nandini its lead for a while, which also has them join.
  const { chapters } = (await (await page.request.get('/api/chapters')).json()) as { chapters: Array<{ id: string; name: string }> };
  await page.request.post('/api/chapters', { data: { id: chapters.find(({ name }) => name === 'Fintech')!.id, joined: false } });
  await page.goto('/chapters');
  await page.getByRole('button', { name: 'Join Fintech' }).click();
  await expect(page.getByRole('button', { name: 'Leave Fintech' })).toBeVisible();
  await page.getByRole('button', { name: 'Leave Fintech' }).click();
  await expect(page.getByRole('button', { name: 'Join Fintech' })).toBeVisible();
  const copy = await (await page.request.get('/api/me/export')).text();
  expect(copy).toContain('98200 11111');
  expect(copy).not.toContain('farhan@example.com');
});

test('a face goes beside a name, in the directory and the news', async ({ browser }) => {
  const page = await another(browser, 'lakshmi');
  await pretendCloudinary(page);
  await page.goto('/me');
  const square = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
  await page.getByLabel('Your picture').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: square });
  await expect(page.getByRole('button', { name: 'Change picture' })).toBeVisible();

  const farhan = await another(browser, 'farhan');
  await pretendCloudinary(farhan);
  await farhan.goto('/directory');
  await farhan.getByRole('searchbox', { name: 'Search' }).fill('Lakshmi');
  const card = farhan.getByRole('link', { name: /Lakshmi/ });
  await expect(card.locator('img')).toHaveAttribute('src', /res\.cloudinary\.com.*avatars/);

  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add a picture' })).toBeVisible();
});
