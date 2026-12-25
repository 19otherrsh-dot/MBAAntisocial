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
