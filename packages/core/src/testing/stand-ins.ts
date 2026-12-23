import { createServer, type IncomingMessage } from 'node:http';
import { FakeProvider } from './fake-provider';

/**
 * Razorpay and Cloudinary, as far as this app can tell, for browser tests.
 * Payments and files live in memory. `/pretend/…` is how a test does what a
 * person or a browser would do at the real one.
 */
const bodyOf = async (request: IncomingMessage): Promise<Record<string, never>> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
};
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

export function startStandIns(port: number) {
  const bank = new FakeProvider();
  const files = new Map<string, { bytes: number; format: string; width: number; height: number }>();
  const asPayment = ({ id, orderId, amount, captured, method, fee, at }: FakeProvider['payments'][number]) => ({ id, order_id: orderId, amount, currency: 'INR', status: captured ? 'captured' : 'failed', method, fee, created_at: seconds(at) });

  const routes: Array<[method: string, path: RegExp, answer: (match: string[], body: Record<string, never>, request: IncomingMessage) => unknown]> = [
    ['GET', /^\/$/, () => ({ ok: true })],
    ['GET', /^\/v1\/orders$/, () => ({ count: 0, items: [] })],
    ['POST', /^\/v1\/orders$/, (_, body) => bank.createOrder(body as never)],
    ['GET', /^\/v1\/orders\/([^/]+)\/payments$/, async ([, order]) => ({ items: (await bank.paymentsOf(order)).map(asPayment) })],
    ['POST', /^\/v1\/payments\/([^/]+)\/refund$/, ([, payment], { amount }, { headers }) => bank.refund(payment, { amount, key: String(headers['x-refund-idempotency']) })],
    ['GET', /^\/v1\/refunds\/([^/]+)$/, ([, id]) => bank.refundStatus(id)],
    ['GET', /^\/v1\/payments$/, () => ({ items: bank.payments.map(asPayment) })],
    ['GET', /^\/v1_1\/[^/]+\/resources\/[^/]+\/[^/]+\/(.+)$/, ([, key]) => files.get(decodeURIComponent(key)) ?? null],
    ['DELETE', /^\/v1_1\//, () => ({ deleted: {} })],
    ['POST', /^\/pretend\/pay$/, (_, { order }) => ({ payment: bank.pay(order) })],
    ['POST', /^\/pretend\/file$/, (_, { key, ...file }) => { files.set(key, file as never); return { ok: true }; }],
    ['GET', /^\/pretend\/refunds\/([^/]+)$/, ([, payment]) => [...bank.refunds.values()].filter((refund) => refund.payment === payment)],
  ];

  return createServer((request, response) => void (async () => {
    const path = new URL(request.url!, 'http://localhost').pathname;
    const found = routes.map(([method, pattern, answer]) => ({ answer, match: method === request.method ? pattern.exec(path) : null })).find(({ match }) => match);
    const result = found ? await found.answer([...found.match!], await bodyOf(request), request) : null;
    response.writeHead(result ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(result ?? {}));
  })().catch((error) => response.writeHead(500).end(String(error)))).listen(port, '127.0.0.1');
}
