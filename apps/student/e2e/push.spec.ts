import { test, expect } from '@playwright/test';
import { courseOf, itemsOf } from '@campus/core/lessons/course';
import { as, open } from './helpers';
import { answer, goOn } from './play';

// The default headless shell refuses every notification; full Chromium does not.
test.use({ ...as('meera'), channel: 'chromium', permissions: ['notifications'] });

test('the profile offers push, and the server accepts only real push addresses', async ({ page }) => {
  await open(page, '/profile');
  await expect(page.getByText('Notify me on this device')).toBeVisible();

  const keys = { p256dh: 'BExample_key-123', auth: 'auth_123' };
  const register = (endpoint: string) => page.request.post('/api/me/push', { data: { endpoint, keys } });
  expect((await register('https://169.254.169.254/latest')).status()).toBe(422);
  expect((await register('https://fcm.googleapis.com.evil.example/x')).status()).toBe(422);

  const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-device';
  expect((await register(endpoint)).status()).toBe(201);
  const listed = await (await page.request.get('/api/me/push')).json();
  expect(listed.devices).toHaveLength(1);
  expect(JSON.stringify(listed)).not.toContain('e2e-device');
  expect((await page.request.delete('/api/me/push', { data: { endpoint } })).status()).toBe(200);
});

test('a push message becomes a notification that can only open this app', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));

  // Hand the worker a message the way the browser would after decrypting one.
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId);
    });
  });
  await cdp.send('ServiceWorker.enable');
  const registrationId = await registered;
  const deliver = (message: object) =>
    cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(page.url()).origin,
      registrationId,
      data: JSON.stringify(message),
    });
  const shown = () =>
    page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return (await registration.getNotifications()).map(({ title, body, data }) => ({ title, body, href: data.href }));
    });

  await deliver({ title: 'Mock in an hour', body: 'With Priya', href: '/sessions?view=bookings', tag: 'a' });
  await expect.poll(shown).toContainEqual({ title: 'Mock in an hour', body: 'With Priya', href: '/sessions?view=bookings' });

  await deliver({ title: 'Elsewhere', body: '', href: 'https://evil.example/login', tag: 'b' });
  await expect.poll(shown).toContainEqual({ title: 'Elsewhere', body: '', href: '/home' });
});

test('finishing a lesson offers a reminder once, where it could reach them', async ({ page }) => {
  await open(page, '/home');
  const items = itemsOf(courseOf('management').flatMap(({ lessons }) => lessons).find(({ id }) => id === 'numbers-1')!);
  await page.goto('/learn/numbers-1');
  for (let turn = 0; turn < items.length; turn += 1) { await answer(page, items); await goOn(page); }
  const offer = page.getByRole('region', { name: 'Same time tomorrow?' });
  await expect(offer).toContainText(/One reminder a day at \d+ (am|pm), and none if you have done a lesson already\./);
  await offer.getByRole('button', { name: 'No thanks' }).click();
  await expect(offer).toHaveCount(0);

  // It can be chosen at any time, and is only ever an hour someone is awake.
  await open(page, '/profile');
  const hour = page.getByLabel('Remind me of a lesson');
  await expect(hour).toHaveValue('never');
  await hour.selectOption({ label: 'At 7 pm' });
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(hour).toHaveValue('19');
  expect((await page.request.patch('/api/me', { data: { practiceAt: 3 } })).status()).toBe(422);
  await page.request.patch('/api/me', { data: { practiceAt: null } });
});
