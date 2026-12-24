import { z } from 'zod';
import { created, ok, route } from '../api/handler';
import { billingSchema, connectAccount, disconnectAccount, keysSchema, paymentSetup, saveBilling } from '../payments/account';
import { accountRows, listPayments, paymentsQuery, periodSchema, reconcile, refundPayment, refundSchema } from '../payments/office';
import { toCsv } from '../csv';
import { objectId } from '../routes/schemas';
import { buyPlan, buySchema, myPlan, withdrawTransfer } from './buy';
import { addOffering, billingDesk, closeOffering, invoiceFirst, letTransferGo, offeringSchema, receivedSchema, rulesSchema, saveRules, setCharging, transferReceived } from './office';
import { asPlatform, PLATFORM } from './platform';

/** Billing's web side, for whichever app mounts it. A college's own admins on one hand, the people who run the platform on the other. */

export const getMyPlan = route({ requireAdmin: true }, async ({ actor }) => ok(await myPlan(actor)));
export const postMyPlan = route({ requireAdmin: true, body: buySchema, rateLimit: 'booking' }, async ({ actor, body }) => ok(await buyPlan(actor, body)));
export const deleteMyPlan = route({ requireAdmin: true, query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ actor, query }) => {
  await withdrawTransfer(actor, query.id);
  return ok({ done: true });
});

export const getBilling = route({ requireOperator: true }, async () => ok(await billingDesk()));
const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rules'), rules: rulesSchema }),
  z.object({ action: z.literal('open'), on: z.boolean() }),
  z.object({ action: z.literal('add_price'), offering: offeringSchema }),
  z.object({ action: z.literal('close_price'), id: objectId }),
  z.object({ action: z.literal('received'), id: objectId, received: receivedSchema }),
  z.object({ action: z.literal('invoice'), id: objectId }),
  z.object({ action: z.literal('let_go'), id: objectId }),
]);
export const patchBilling = route({ requireOperator: true, body: change, rateLimit: 'write' }, async ({ actor, body }) => {
  switch (body.action) {
    case 'rules': await saveRules(actor, body.rules); break;
    case 'open': await setCharging(actor, body.on); break;
    case 'add_price': return created(await addOffering(actor, body.offering));
    case 'close_price': await closeOffering(actor, body.id); break;
    case 'received': await transferReceived(actor, body.id, body.received); break;
    case 'invoice': return ok(await invoiceFirst(actor, body.id));
    case 'let_go': await letTransferGo(actor, body.id); break;
  }
  return ok({ done: true });
});

/* The platform's own payments, through the same code as a college's. */
export const getPlatformPayments = route({ requireOperator: true, query: paymentsQuery }, async ({ query }) => ok(await listPayments(PLATFORM, query)));
export const postPlatformRefund = route({ requireOperator: true, body: refundSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await refundPayment(asPlatform(actor), params.id, body);
  return ok({ done: true });
});
export const postPlatformCheck = route({ requireOperator: true, body: periodSchema, rateLimit: 'figures' }, async ({ actor, body }) => ok(await reconcile(asPlatform(actor), body)));
export const getPlatformAccounts = route({ requireOperator: true, query: periodSchema, rateLimit: 'figures' }, async ({ query }) =>
  new Response(toCsv(await accountRows(PLATFORM, query)), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="platform-accounts.csv"' } }));
export const getPlatformSetup = route({ requireOperator: true }, async () => ok(await paymentSetup(PLATFORM)));
export const postPlatformAccount = route({ requireOperator: true, body: keysSchema, rateLimit: 'paymentKeys' }, async ({ actor, body }) => created(await connectAccount(asPlatform(actor), body)));
export const patchPlatformAccount = route({ requireOperator: true, body: billingSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await saveBilling(asPlatform(actor), body);
  return ok({ done: true });
});
export const deletePlatformAccount = route({ requireOperator: true, rateLimit: 'write' }, async ({ actor }) => {
  await disconnectAccount(asPlatform(actor));
  return ok({ done: true });
});
