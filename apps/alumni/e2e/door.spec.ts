import { writeFileSync } from 'node:fs';
import { chromium, test, expect, type Page } from '@playwright/test';
import QRCode from 'qrcode';
import { authFile } from './global-setup';
import { another, as, fitsTheScreen } from './support';

/** What the door says about the last person. Next.js keeps an empty alert of its own on every page. */
const answer = (page: Page) => page.locator('main').getByRole('alert');
const COFFEE = 'Filter coffee, Pune';

/** The door page for the seeded coffee morning, which Lakshmi runs. */
async function doorOf(page: Page): Promise<string> {
  const { events } = await (await page.request.get('/api/organise/events?when=ahead')).json();
  return `/door/${events.find((event: { title: string }) => event.title === COFFEE).id}`;
}
/** Nobody is in yet, whichever size of screen ran before this one. */
async function emptyRoom(page: Page, door: string) {
  const path = `/api/organise/events/${door.split('/').pop()}/door`;
  const { people } = await (await page.request.get(path)).json();
  await page.request.post(path, { data: { entries: people.map(({ id }: { id: string }) => ({ id, in: false, at: new Date().toISOString() })) } });
}

test('checking people in carries on with no signal, survives a reload, and is sent when it is back', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await another(browser, 'lakshmi');
  const door = await doorOf(page);
  await emptyRoom(page, door);
  await page.goto(door);
  await expect(page.getByText('0 of 3 are in')).toBeVisible();
  await expect(page.getByText('Ready to work without a signal.')).toBeVisible();
  await fitsTheScreen(page);

  await page.context().setOffline(true);
  await page.getByLabel('Find by name').fill('ishaan');
  await page.getByRole('button', { name: 'Let in Ishaan Gupta' }).click();
  await expect(answer(page)).toContainText('Ishaan Gupta is in');
  await expect(page.getByText('No signal. Carry on, 1 will be sent when it is back.')).toBeVisible();
  // The phone is dropped, and the page opened again with no signal at all.
  await page.reload();
  await expect(page.getByText('1 of 3 are in')).toBeVisible();
  await page.getByRole('button', { name: 'Let in Rhea Gupta' }).click();
  await expect(page.getByText('2 of 3 are in')).toBeVisible();

  // Meanwhile, someone at another door lets in the third.
  const other = await (await browser.newContext(as('lakshmi'))).newPage();
  await other.goto(door);
  await other.getByRole('button', { name: 'Let in Lakshmi Menon' }).click();
  // Not counted: a check-in can reach the college while its answer never comes back. The first phone keeps it, and sends it again.
  await expect(answer(other)).toContainText('Lakshmi Menon is in');

  await page.context().setOffline(false);
  await expect(page.getByText('3 of 3 are in')).toBeVisible();
  await expect(page.getByText('No signal.')).toHaveCount(0);
  await other.reload();
  await expect(other.getByText('3 of 3 are in')).toBeVisible();
});

test('a ticket opens with no signal, and is gone from the phone after signing out', async ({ browser }) => {
  const page = await another(browser, 'ishaan');
  const { events } = await (await page.request.get('/api/events?when=mine')).json();
  const id = events.find((event: { title: string }) => event.title === COFFEE).id;
  await page.goto(`/events/${id}`);
  await page.getByRole('link', { name: 'Show tickets' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();
  await page.context().setOffline(true);
  await page.goto(`/events/${id}/ticket`);
  await expect(page.getByRole('img', { name: 'QR code for Ishaan Gupta' })).toBeVisible();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();
  await page.goto('/directory');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'A ticket' })).toBeVisible();
  await page.context().setOffline(false);

  // Leaving clears the phone. The session itself is kept for the other tests, so its end is stopped short.
  await page.route('**/api/auth/signout', (route) => route.abort());
  await page.goto('/me');
  await page.locator('#content').getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(async () => expect(await page.evaluate(async () => (await caches.keys()).filter((key) => key.startsWith('pages-')))).toEqual([])).toPass();
});

/** A few seconds of a QR code held up to a camera, as uncompressed video. */
function filmOf(text: string, file: string) {
  const [width, height, scale] = [640, 480, 8];
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
  const light = Buffer.alloc(width * height, 235);
  const [left, top] = [Math.floor((width - size * scale) / 2), Math.floor((height - size * scale) / 2)];
  for (let y = 0; y < size * scale; y += 1) for (let x = 0; x < size * scale; x += 1) if (data[Math.floor(y / scale) * size + Math.floor(x / scale)]) light[(top + y) * width + left + x] = 16;
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, Buffer.alloc((width * height) / 2, 128)]);
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420\n`), ...Array.from({ length: 10 }, () => frame)]));
}

test('the camera reads a ticket', async ({ browser, baseURL }, info) => {
  const setup = await another(browser, 'lakshmi');
  const door = await doorOf(setup);
  await emptyRoom(setup, door);
  // The ticket as its owner sees it: the picture itself is what is held up, so its text comes from the server.
  const ishaan = await another(browser, 'ishaan');
  await ishaan.goto(`/events/${door.split('/').pop()}/ticket`);
  const svg = await ishaan.getByRole('img', { name: 'QR code for Ishaan Gupta' }).locator('svg').evaluate((element) => element.outerHTML);
  const text = await read(ishaan, svg);

  const film = info.outputPath('ticket.y4m');
  filmOf(text, film);
  const phone = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`] });
  try {
    const page = await (await phone.newContext({ storageState: authFile('lakshmi'), baseURL, permissions: ['camera'] })).newPage();
    await page.goto(door);
    await page.getByRole('button', { name: 'Scan tickets' }).click();
    await expect(answer(page)).toContainText('Ishaan Gupta');
    await expect(page.getByText('1 of 3 are in')).toBeVisible();
    // Held up a second time, it says so.
    await expect(answer(page)).toContainText(/is in|Already came in/);
  } finally {
    await phone.close();
  }
});

/** Reads a QR picture the way the door does. */
async function read(page: Page, svg: string): Promise<string> {
  const { data, width, height } = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/svg+xml;base64,${btoa(source.replace('<svg ', '<svg width="400" height="400" '))}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 440;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 440, 440);
    context.drawImage(image, 20, 20, 400, 400);
    const pixels = context.getImageData(0, 0, 440, 440);
    return { data: [...pixels.data], width: pixels.width, height: pixels.height };
  }, svg);
  const { default: jsQR } = await import('jsqr');
  return jsQR(Uint8ClampedArray.from(data), width, height)!.data;
}
