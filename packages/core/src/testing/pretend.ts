import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Tells the stand-in server (see `stand-ins.ts`) what a person or a browser would have done at the real thing. */
export const pretender = (port: number) => async (request: APIRequestContext, path: string, data?: object) => {
  const url = `http://127.0.0.1:${port}/pretend/${path}`;
  const response = data ? await request.post(url, { data }) : await request.get(url);
  expect(response.ok(), path).toBe(true);
  return response.json();
};

/** In place of Cloudinary: takes the file, and shows a plain square for every picture. */
export async function pretendCloudinary(page: Page, port: number) {
  await page.route('https://api.cloudinary.com/**', async (route) => {
    const body = route.request().postDataBuffer()!.toString('latin1');
    const field = (name: string) => new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1] ?? '';
    await pretender(port)(page.request, 'file', { key: field('public_id'), bytes: body.length, format: 'png', width: 40, height: 40 });
    await route.fulfill({ json: {}, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.route('https://res.cloudinary.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="teal"/></svg>' }));
}


/** In place of Razorpay's form: a button that pays, or agrees to go on paying, and reports back as theirs does. */
export async function pretendRazorpay(page: Page, port: number) {
  const pretend = pretender(port);
  await page.exposeFunction('payAtBank', async (order?: string, mandate?: string) => (mandate ? await pretend(page.request, 'charge', { mandate }) : await pretend(page.request, 'pay', { order })).payment);
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options; }
      on() {}
      open() {
        const button = document.createElement('button');
        button.textContent = 'Pay at the bank';
        button.onclick = async () => { button.remove(); await window.payAtBank(this.options.order_id, this.options.subscription_id); this.options.handler({}); };
        document.body.prepend(button);
      }
    };`,
  }));
}
