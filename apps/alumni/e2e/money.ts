import { createHmac } from 'node:crypto';
import { pretendCloudinary as cloudinary, pretender, pretendRazorpay as razorpay } from '@campus/core/testing/pretend';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Where the stand-in for Razorpay and Cloudinary listens: see the Playwright config. */
const PORT = Number(process.env.E2E_ALUMNI_PORT ?? 3100) + 50;
/** Playwright's own request object, so none of this goes through the page. */
const pretend = pretender(PORT);
export const pretendCloudinary = (page: Page) => cloudinary(page, PORT);
export const refundsSent = (request: APIRequestContext, payment: string): Promise<Array<{ amount: number }>> => pretend(request, `refunds/${payment}`);
export const payAtBank = async (request: APIRequestContext, order: string): Promise<string> => (await pretend(request, 'pay', { order })).payment;

export const pretendRazorpay = (page: Page) => razorpay(page, PORT);

/** Connects the college's Razorpay account, on screen, and gives back what Razorpay would be told. */
export async function connectRazorpay(office: Page): Promise<{ hook: string; secret: string }> {
  await office.goto('/office/payments');
  await office.getByRole('tab', { name: 'Setup' }).click();
  // Connected already when the other size of screen ran first.
  await expect(office.getByLabel('Key ID').or(office.getByRole('button', { name: 'Change keys' }))).toBeVisible();
  if (await office.getByRole('button', { name: 'Change keys' }).isVisible()) await office.getByRole('button', { name: 'Change keys' }).click();
  await office.getByLabel('Key ID').fill('rzp_test_standin1');
  await office.getByLabel('Key secret').fill('not-a-real-secret');
  await office.getByRole('button', { name: 'Connect', exact: true }).click();
  const shown = office.getByRole('region', { name: 'Razorpay account' }).locator('code');
  await expect(shown).toHaveCount(2);
  const [hook, secret] = await shown.allTextContents();
  await office.getByLabel('Registered name').fill('IIMA Alumni Association');
  await office.getByLabel('Address', { exact: true }).fill('Vastrapur, Ahmedabad 380015');
  await office.getByLabel('State').selectOption({ label: 'Gujarat' });
  await office.getByLabel('Invoice numbers start with').fill('ALM');
  await office.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(office.getByText('New receipts use this')).toBeVisible();
  return { hook, secret };
}

/** For tests that need an account and not its webhook secret. Connecting is limited to a few times an hour, and one server sees both sizes of screen. */
export async function haveRazorpay(office: Page): Promise<void> {
  const { account } = await (await office.request.get('/api/office/payments/setup')).json();
  if (!account) await connectRazorpay(office);
}

/** Razorpay reporting a payment, signed as it signs them. */
export function report(request: APIRequestContext, { hook, secret }: { hook: string; secret: string }, order: string) {
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { order_id: order } } } });
  return request.post(hook, { data: body, headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': createHmac('sha256', secret).update(body).digest('hex') } });
}
