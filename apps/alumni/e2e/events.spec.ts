import { test, expect, type Page } from '@playwright/test';
import { connectRazorpay, haveRazorpay, payAtBank, pretendCloudinary, pretendRazorpay, refundsSent, report } from './money';
import { another, fitsTheScreen } from './support';

const inDays = (days: number, hour: number) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.toLocaleDateString('en-CA')}T${String(hour).padStart(2, '0')}:00`;
};

interface Plan {
  title: string;
  days?: number;
  places?: number;
  price?: string;
  guest?: string;
}
/** Sets up an event on screen and publishes it. Gives back its id. */
async function organise(page: Page, { title, days = 1, places = 20, price, guest }: Plan): Promise<string> {
  await page.goto('/organise');
  await page.getByRole('button', { name: 'New event' }).click();
  await page.getByLabel('Name', { exact: true }).first().fill(title);
  await page.getByLabel('Starts').fill(inDays(days, 20));
  await page.getByLabel('Ends').fill(inDays(days, 23));
  await page.getByLabel('Place', { exact: false }).first().fill('Main lawn');
  await page.getByLabel('Places in all').fill(String(places));
  if (guest !== undefined) {
    await page.getByLabel('Guests each person may bring').fill('2');
    await page.getByRole('button', { name: 'Ticket for guests' }).click();
    await page.getByRole('group', { name: 'Ticket 2' }).getByLabel('Price, ₹').fill(guest);
  }
  if (price !== undefined) {
    await page.getByRole('group', { name: 'Ticket 1' }).getByLabel('Price, ₹').fill(price);
    await page.getByLabel('Full refund if they cancel by').fill(inDays(0, 23));
  }
  await fitsTheScreen(page);
  await page.getByRole('button', { name: 'Save as a draft' }).click();
  await page.waitForURL(/\/organise\/[0-9a-f]{24}$/);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('button', { name: 'See its page' })).toBeVisible();
  return page.url().split('/').pop()!;
}

test('someone buys tickets, is told once however often Razorpay reports it, and gets a refund', async ({ browser }, { project }) => {
  test.setTimeout(90_000);
  const office = await another(browser, 'office');
  const razorpay = await connectRazorpay(office);
  const id = await organise(office, { title: `Paid dinner ${project.name}`, days: 3, price: '1500', guest: '500' });

  const page = await another(browser, 'farhan');
  await pretendRazorpay(page);
  await page.goto(`/events/${id}`);
  await page.getByRole('button', { name: 'Bring a guest' }).click();
  await page.getByPlaceholder('Their name').fill('Sameer Ali');
  await page.getByRole('button', { name: 'Go to payment' }).click();
  await page.waitForURL('**/pay/*');
  await expect(page.getByRole('heading')).toHaveText(new RegExp(`Paid dinner ${project.name}`));
  await expect(page.getByRole('button', { name: 'Pay ₹2,000' })).toBeVisible();
  await fitsTheScreen(page);
  const payment = page.url().split('/').pop()!;

  // Paid, but the browser is closed before it can say so. Razorpay reports it, three times over.
  const order = await page.evaluate(() => document.documentElement.innerHTML.match(/order_\d+/)![0]);
  const paid = await payAtBank(page.request, order);
  expect((await report(page.request, { ...razorpay, secret: 'wrong' }, order)).status()).toBe(401);
  const answers = await Promise.all([1, 2, 3].map(() => report(page.request, razorpay, order)));
  expect(answers.map((answer) => answer.status())).toEqual([200, 200, 200]);

  // Going back to pay again finds it is done.
  await page.goto(`/pay/${payment}`);
  await page.waitForURL(`**/events/${id}`);
  await expect(page.getByRole('heading', { name: 'You are going' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Receipt ALM/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Show tickets' }).click();
  await expect(page.getByRole('img', { name: /QR code for/ })).toHaveCount(2);

  await page.goto('/payments');
  await page.getByRole('link', { name: /^Receipt ALM/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Receipt' })).toBeVisible();
  await expect(page.getByText('IIMA Alumni Association')).toBeVisible();
  const receipt = page.url();
  const nandini = await another(browser, 'nandini');
  expect((await nandini.goto(receipt))!.status()).toBe(404);

  // The office sends the guest's money back, then the event is called off and the rest follows.
  await office.goto('/office/payments');
  await office.getByRole('row', { name: new RegExp(`Farhan.*Paid dinner ${project.name}`, 's') }).getByRole('button', { name: /Refund/ }).click();
  await office.getByLabel('Amount, ₹').fill('500');
  await office.getByLabel('Why').fill('Sameer could not come');
  await office.getByRole('dialog').getByRole('button', { name: 'Refund ₹500' }).click();
  await expect(office.getByText('Refund on its way')).toBeVisible();
  await expect(async () => expect((await refundsSent(page.request, paid)).map(({ amount }) => amount)).toEqual([50_000])).toPass();
  await office.goto(`/organise/${id}`);
  await office.getByRole('tab', { name: 'Details' }).click();
  await office.getByRole('button', { name: 'Cancel event' }).click();
  await office.getByRole('button', { name: 'Cancel the event' }).click();
  await expect(async () => expect((await refundsSent(page.request, paid)).map(({ amount }) => amount)).toEqual([50_000, 150_000])).toPass({ timeout: 20_000 });
  await page.goto('/payments');
  await expect(page.getByRole('link', { name: /^Credit note/ })).not.toHaveCount(0);

  // What Razorpay has and what we have agree.
  await office.goto('/office/payments');
  await office.getByRole('tab', { name: 'Check and export' }).click();
  await office.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(office.getByText('Everything matches')).toBeVisible();
  await fitsTheScreen(office);
});

test('paying through the form ends back at the event, and a place that is not paid for can be let go', async ({ browser }, { project }) => {
  test.setTimeout(60_000);
  const office = await another(browser, 'office');
  await haveRazorpay(office);
  const id = await organise(office, { title: `One seat ${project.name}`, places: 1, price: '100' });
  const page = await another(browser, 'farhan');
  await pretendRazorpay(page);
  await page.goto(`/events/${id}`);
  await page.getByRole('button', { name: 'Go to payment' }).click();
  await page.waitForURL('**/pay/*');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('heading', { name: 'Your places are being held' })).toBeVisible();

  // The last seat is held, so the next person waits, and gets it when it is let go.
  const next = await another(browser, 'lakshmi');
  await pretendRazorpay(next);
  await next.goto(`/events/${id}`);
  await next.getByRole('button', { name: 'Join the waiting list' }).click();
  await expect(next.getByRole('heading', { name: 'You are on the waiting list' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('It is full.')).toBeVisible();
  await expect(async () => {
    await next.reload();
    await expect(next.getByText('A place has come up for you.')).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await next.getByRole('button', { name: 'Go to payment' }).click();
  await next.getByRole('button', { name: 'Pay ₹100' }).click();
  await next.getByRole('button', { name: 'Pay at the bank' }).click();
  await expect(next.getByRole('heading', { name: 'You are going' })).toBeVisible();
});

test('a chapter lead runs their own chapter and nothing else', async ({ browser }, { project }) => {
  const lakshmi = await another(browser, 'lakshmi');
  const farhan = await another(browser, 'farhan');
  const id = await organise(lakshmi, { title: `Pune walk ${project.name}` });
  await fitsTheScreen(lakshmi);

  // Another lead, of another chapter: not in the list, not by its address, and not at the door.
  await farhan.goto('/organise');
  await expect(farhan.getByRole('heading', { name: 'Run events' })).toBeVisible();
  await expect(farhan.getByText('Nothing planned')).toBeVisible();
  await farhan.goto(`/organise/${id}`);
  await expect(farhan.getByText('That event is no longer here.')).toBeVisible();
  for (const path of ['', '/people', '/people/file', '/door', '/photos']) expect((await farhan.request.get(`/api/organise/events/${id}${path}`)).status(), path).toBe(404);
  expect((await farhan.request.post(`/api/organise/events/${id}`, { data: { action: 'cancel' } })).status()).toBe(404);

  // Nor does leading a chapter open the office, to them or to either lead.
  for (const path of ['payments', 'payments/setup', 'plans', 'members', 'people?q=na', 'overview']) expect((await lakshmi.request.get(`/api/office/${path}`)).status(), path).toBe(403);
  // Somebody who leads nothing, and the office of another college.
  expect((await (await another(browser, 'nandini')).request.get('/api/organise/events')).status()).toBe(403);
  const theirs = await another(browser, 'otherOffice');
  for (const path of ['', '/people', '/door']) expect((await theirs.request.get(`/api/organise/events/${id}${path}`)).status(), path).toBe(404);
  // Someone outside the chapter cannot see what is only for it.
  expect((await farhan.request.get(`/api/events/${id}`)).status()).toBe(404);
});

test('the office appoints a lead, who can then describe the chapter', async ({ browser }, { project }) => {
  const office = await another(browser, 'office');
  const nandini = await another(browser, 'nandini');
  await office.goto('/chapters');
  await office.getByRole('link', { name: 'Fintech' }).click();
  await office.getByRole('button', { name: 'Add a lead' }).click();
  await office.getByLabel('Find someone').fill('Nandini');
  await office.getByRole('button', { name: /^Nandini Rao/ }).click();
  await office.getByRole('button', { name: 'Make them a lead' }).click();
  await expect(office.getByRole('button', { name: 'Stop Nandini Rao leading' })).toBeVisible();
  await nandini.goto('/chapters');
  await nandini.getByRole('link', { name: 'Fintech' }).click();
  await nandini.getByRole('button', { name: 'Edit' }).click();
  await nandini.getByRole('textbox', { name: 'About' }).fill(`Payments, lending and regulators. ${project.name}`);
  await nandini.getByRole('button', { name: 'Save' }).click();
  await expect(nandini.getByText(`regulators. ${project.name}`)).toBeVisible();
  await fitsTheScreen(nandini);
  await office.getByRole('button', { name: 'Stop Nandini Rao leading' }).click();
  await office.getByRole('button', { name: 'Remove as lead' }).click();
  await expect(office.getByRole('button', { name: 'Stop Nandini Rao leading' })).toHaveCount(0);
  await nandini.reload();
  await expect(nandini.getByRole('heading', { name: 'Fintech' })).toBeVisible();
  await expect(nandini.getByRole('button', { name: 'Edit' })).toHaveCount(0);
});

test('photos from an event go straight to the file store, and come down when someone in one asks', async ({ browser }) => {
  const page = await another(browser, 'nandini');
  await pretendCloudinary(page);
  await page.goto('/events');
  await page.getByRole('tab', { name: 'Past' }).click();
  await page.getByRole('link', { name: /Autumn talk/ }).click();
  const photo = { name: 'stage.png', mimeType: 'image/png', buffer: Buffer.alloc(6_000_000, 1) };
  await expect(page.getByRole('button', { name: 'Add photos' })).toBeVisible();
  await page.getByLabel('Choose photos').setInputFiles([photo, { ...photo, name: 'virus.exe' }]);
  await expect(page.getByText(/virus\.exe:/)).toBeVisible();
  const own = page.getByRole('button', { name: /from Nandini Rao/ });
  await expect(own).toHaveCount(1);

  const farhan = await another(browser, 'farhan');
  await pretendCloudinary(farhan);
  await farhan.goto(page.url());
  await farhan.getByRole('button', { name: /from Nandini Rao/ }).click();
  await farhan.getByRole('button', { name: 'I am in this. Take it down' }).click();
  await expect(farhan.getByText('Nobody can see it now')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Photos' })).toBeVisible();
  await expect(own).toHaveCount(0);

  const office = await another(browser, 'office');
  await pretendCloudinary(office);
  await office.goto(`/organise/${page.url().split('/').pop()}`);
  await office.getByRole('button', { name: 'Delete' }).click();
  await expect(office.getByRole('heading', { name: 'Photos someone wants taken down' })).toHaveCount(0);
});

test('a membership has a card that anyone can check, until it is replaced', async ({ browser }, { project }) => {
  const office = await another(browser, 'office');
  await office.goto('/office/memberships');
  await office.getByRole('button', { name: 'New plan' }).click();
  const plan = `Friend ${project.name}`;
  await office.getByLabel('Name', { exact: true }).fill(plan);
  await office.getByLabel('Price, ₹').fill('0');
  await office.getByRole('button', { name: 'Open it' }).click();
  await expect(office.getByRole('heading', { name: plan })).toBeVisible();
  await fitsTheScreen(office);

  const page = await another(browser, project.name === 'mobile' ? 'farhan' : 'lakshmi');
  await page.goto('/membership');
  await page.getByRole('button', { name: `Join with ${plan}` }).click();
  await expect(page.getByRole('heading', { name: /^Member until/ })).toBeVisible();
  const card = async () => (await (await page.request.get('/api/membership')).json()).member.cardUrl as string;
  const url = await card();
  await page.getByRole('button', { name: 'Show card' }).click();
  await expect(page.getByRole('img', { name: 'QR code to check this card' })).toBeVisible();
  await fitsTheScreen(page);

  const shop = await another(browser);
  await shop.goto(url);
  await expect(shop.getByRole('heading', { name: 'Current member' })).toBeVisible();
  await expect(shop.getByText('@example.com')).toHaveCount(0);
  await page.goto('/membership');
  await page.getByRole('button', { name: 'Replace card' }).click();
  await page.getByRole('button', { name: 'Replace it' }).click();
  await expect(page.getByText('Card replaced')).toBeVisible();
  await shop.reload();
  await expect(shop.getByRole('heading', { name: 'This card is not valid' })).toBeVisible();
  await shop.goto(await card());
  await expect(shop.getByRole('heading', { name: 'Current member' })).toBeVisible();
  await office.getByRole('button', { name: `Close ${plan}` }).click();
  await office.getByRole('button', { name: 'Close it' }).click();
});

test('only the payment page may load Razorpay', async ({ browser }) => {
  const page = await another(browser, 'nandini');
  const policy = async (path: string) => (await page.request.get(path, { maxRedirects: 0 })).headers()['content-security-policy'];
  expect(await policy('/events')).not.toContain('razorpay');
  expect(await policy('/pay/000000000000000000000000')).toContain('https://*.razorpay.com');
});
