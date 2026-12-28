import { test, expect } from '@playwright/test';
import { isInstallable } from '@campus/core/testing/installable';
import { another, as } from './support';

test.use(as('farhan'));
// There is nothing here that a smaller screen changes, and both would be undoing each other’s block.
test.beforeEach(({}, { project }) => test.skip(project.name === 'mobile'));

test('someone blocked is out of the directory for both, until it is undone', async ({ page, browser }) => {
  const lakshmi = await another(browser, 'lakshmi');
  const sees = async (who: typeof page, name: string) => {
    await who.goto('/directory');
    await expect(who.getByRole('link', { name: /Nandini Rao/ })).toBeVisible();
    return (await who.getByRole('link', { name: new RegExp(name) }).count()) > 0;
  };
  expect([await sees(page, 'Lakshmi Menon'), await sees(lakshmi, 'Farhan')]).toEqual([true, true]);

  await page.goto('/directory');
  await page.getByRole('link', { name: /Lakshmi Menon/ }).click();
  await page.getByRole('button', { name: 'Block Lakshmi Menon' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
  await page.waitForURL('**/directory');
  expect([await sees(page, 'Lakshmi Menon'), await sees(lakshmi, 'Farhan')]).toEqual([false, false]);

  await page.goto('/me');
  await page.getByRole('button', { name: 'Unblock Lakshmi Menon' }).click();
  await expect(page.getByRole('heading', { name: 'People you blocked' })).toHaveCount(0);
  expect(await sees(page, 'Lakshmi Menon')).toBe(true);
});

test('a phone can install it, and a store can be told it is ours', async ({ page, request }) => {
  await isInstallable(page.request);
  const [android] = await (await request.get('/.well-known/assetlinks.json')).json();
  expect(android.target).toEqual({ namespace: 'android_app', package_name: 'com.example.alumni', sha256_cert_fingerprints: ['AB:CD', 'EF:01'] });
  const apple = await (await request.get('/.well-known/apple-app-site-association')).json();
  expect(apple.webcredentials.apps).toEqual(['TEAMID1234.com.example.alumni']);
  await page.goto('/legal/delete-account');
  await expect(page.getByRole('link', { name: 'help@example.com' })).toBeVisible();
});

test('the office hides the one reply that is the trouble, and can put back what it hid', async ({ page, browser }) => {
  const [nandini, office] = [await another(browser, 'nandini'), await another(browser, 'office')];
  const text = `Who is in town in March? ${Date.now().toString(36)}`;
  const post = await (await page.request.post('/api/feed', { data: { text, audience: 'college' } })).json();
  const act = async (who: typeof page, data: object) => expect((await who.request.patch(`/api/feed/${post.id}`, { data })).ok()).toBe(true);
  await act(nandini, { action: 'reply', text: 'Not you again, I hope' });
  await act(nandini, { action: 'report', reason: 'I should not have written that' });

  await office.goto('/office/reports');
  const card = office.getByRole('article', { name: 'Post by Farhan Ali' }).filter({ hasText: text });
  await expect(card.getByText('Reported by 1 person')).toBeVisible();
  await card.getByRole('button', { name: 'Hide the reply by Nandini Rao' }).click();
  await office.getByRole('dialog').getByRole('button', { name: 'Hide it' }).click();
  await expect(card.getByRole('button', { name: 'Put back the reply by Nandini Rao' })).toBeVisible();
  await page.goto('/home');
  const mine = page.getByRole('article').filter({ hasText: text });
  // With nothing to read, the button asks for a reply. With one, it counts it.
  await expect(mine.getByRole('button', { name: 'Reply', exact: true })).toBeVisible();

  await card.getByRole('button', { name: 'Hide the post' }).click();
  await office.getByRole('dialog').getByLabel('A word to whoever wrote it').fill('Try the events page.');
  await office.getByRole('dialog').getByRole('button', { name: 'Hide it' }).click();
  await expect(card).toHaveCount(0);

  // He is told, and asks. The office says no.
  await page.goto('/home');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await page.getByRole('button', { name: /Your post was hidden/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Your post is hidden', level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Try the events page.');
  await expect(page.getByRole('main')).not.toContainText('I should not have written that');
  await page.getByLabel('Think this is wrong?').fill('It is a question, and not an event.');
  await page.getByRole('button', { name: 'Ask for a second look' }).click();
  await expect(page.getByText('Someone will look at it again')).toBeVisible();
  await office.reload();
  const look = office.getByRole('article', { name: 'A second look at a post' }).filter({ hasText: text });
  await look.getByRole('button', { name: 'Keep it hidden' }).click();
  await office.getByRole('dialog').getByRole('button', { name: 'Keep it hidden' }).click();
  await expect(look).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/and it stays hidden$/)).toBeVisible();
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
  await expect(mine).toHaveCount(0);

  await office.getByRole('tab', { name: 'Hidden' }).click();
  await expect(card.getByText('Hidden by Alumni Office')).toBeVisible();
  await card.getByRole('button', { name: 'Put the post back' }).click();
  await card.getByRole('button', { name: 'Put back the reply by Nandini Rao' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await mine.getByRole('button', { name: '1 reply' }).click();
  await expect(mine.getByText('Not you again')).toBeVisible();
});
